import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { submitPlan, uploadTemplate as uploadTemplateAction } from '@/app/o/[org]/launches/actions';
import { appendEvent, createLaunch, dayAt, launchSlip, launchView, saveConfig, uploadTemplate } from '@/app/o/[org]/launches/store';
import type { OrgCtx } from '@/core/authz/guards';
import { dbSystem as db } from '@/core/db/system'; // fixtures run as the owner role (RLS enforce leg)
import { Refused } from '@/core/errors';
import type { Role } from '@/generated/prisma/enums';
import { type EventType, type Replay, canonical, loadTemplate, replay } from '@/lib/launch';
import { diff } from '../../scripts/launch/cases';
import { discover } from '../invariants/harness';
import { resetAuthTables } from '../helpers/auth';
import { actAs, addMember, makeOrg } from '../helpers/org';

// PHASE-2-PLAN 2.7, Phase 2 exit criteria 2 to 5. LC-01 and LC-02 are cast through the store, one event at a time, as
// the people the PRD names, on the days it names (the clock's instant is passed in at noon UTC; the org's offset is the
// illustrative 0). Read back by replay, they must give what launch:eval gives once user ids are mapped back to names.

beforeEach(resetAuthTables);

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const golden: { id: string; input: Any; expect: Any }[] = read('fixtures/golden/lifecycle.json').cases;
const mini = read('config/launchkit/templates/mini-launch.v1.json');
const config = { rules: read('config/launchkit/readiness-rules.json'), policy: read('config/launchkit/decision-policy.json') };
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const PEOPLE: [string, Role][] = [['p.imani', 'admin'], ['p.odile', 'member'], ['p.wen', 'member'], ['p.bram', 'member'], ['p.ines', 'member']];

/** The same projection scripts/launch/cases.ts makes for the lifecycle family. */
const project = (r: Replay) => ({
  codes: r.log.map((l) => l.code),
  ok_count: r.log.filter((l) => l.code === 'OK').length,
  refused_count: r.log.filter((l) => l.code !== 'OK').length,
  details: Object.fromEntries(r.log.filter((l) => l.details.length).map((l) => [String(l.seq), l.details])),
  final: { state: r.state, launch_date: r.launch_date, decision: r.decision, conditions: Object.fromEntries((r.decision?.conditions ?? []).map((x) => [x.id, x])) },
});

async function org(slug: string) {
  const o = await makeOrg(slug);
  const ctx = new Map<string, OrgCtx>();
  const id = new Map<string, string>();
  for (const [name, role] of PEOPLE) {
    const u = await addMember(o.id, role, `${name.slice(2)}@${slug}.example.test`);
    id.set(name, u.id);
    ctx.set(name, await actAs(u.id, slug));
  }
  const toIds = (v: unknown) => {
    let s = canonical(v);
    for (const [name, uid] of id) s = s.replaceAll(`"${name}"`, `"${uid}"`);
    return JSON.parse(s);
  };
  const toNames = (v: unknown) => {
    let s = canonical(v);
    for (const [name, uid] of id) s = s.replaceAll(`"${uid}"`, `"${name}"`);
    return JSON.parse(s);
  };
  return { o, ctx, id, toIds, toNames };
}

/** Cast a golden case's events through the store; returns the launch id. */
async function cast(f: Awaited<ReturnType<typeof org>>, events: Any[]): Promise<string> {
  const [first, ...rest] = events;
  const p = f.toIds(first!.payload);
  const created = await createLaunch(f.ctx.get(first!.actor)!, { templateKey: 'mini-launch', name: p.name, kind: p.kind, launchDate: p.launch_date, sponsor: p.sponsor, approver: p.approver }, { now: noon(first!.on) });
  expect(created.code).toBe('OK');
  for (const e of rest) {
    const r = await appendEvent(f.ctx.get(e.actor)!, created.launchId!, e.type as EventType, f.toIds(e.payload), { now: noon(e.on) });
    expect([r.seq, r.on]).toEqual([e.seq, e.on]);
  }
  return created.launchId!;
}

describe('LC-01 and LC-02 through the store (exit criterion 3)', () => {
  it.each(golden.map((c) => [c.id, c]))('%s read back by replay equals launch:eval', async (_, c) => {
    const f = await org(`lc-${c.id.toLowerCase()}`);
    const id = await cast(f, c.input.events);
    const view = await launchView(f.ctx.get('p.imani')!, id, { now: noon('2027-06-01') });
    const named = f.toNames(view.replay) as Replay;

    expect(diff(c.expect, project(named))).toEqual([]);
    const direct = replay(loadTemplate(mini), config, c.input.events);
    expect(canonical(named)).toBe(canonical(direct));

    // Stored codes are the replay's codes; refused events are rows too; the trail is in seq order.
    expect(view.consistent).toBe(true);
    expect(view.trail.map((t) => t.code)).toEqual(c.expect.codes);
    expect(view.trail.map((t) => t.seq)).toEqual(c.input.events.map((e: Any) => e.seq));
    expect(view.launch).toMatchObject({ templateKey: 'mini-launch', templateVersion: 1, rulesVersion: 1, policyVersion: 1, planStart: c.input.events[0].on });

    // One audit row per accepted event, in the same transaction; none for a refused one.
    const audited = await db.auditEvent.findMany({ where: { orgId: f.o.id, action: { startsWith: 'launch.' }, NOT: { action: { in: ['launch.config.saved', 'launch.template.uploaded'] } } } });
    expect(audited.length).toBe(c.expect.ok_count);
    expect(await db.launchEvent.count({ where: { orgId: f.o.id } })).toBe(c.input.events.length);
    expect((await db.launchPerson.findMany({ where: { launchId: id }, orderBy: { role: 'asc' } })).map((p) => [p.role, f.toNames(p.userId)])).toEqual([
      ['approver', 'p.wen'],
      ['lead', 'p.imani'],
      ['sponsor', 'p.odile'],
    ]);
  });

  it('the board, gates, schedule and slip read by replay on LC-01 at seq 18 (2027-04-08)', async () => {
    const f = await org('lc-board');
    const events = golden.find((c) => c.id === 'LC-01')!.input.events.filter((e: Any) => e.seq <= 18);
    const id = await cast(f, events);
    const v = await launchView(f.ctx.get('p.bram')!, id, { now: noon('2027-04-08') });
    expect(v.today).toBe('2027-04-08');
    expect(v.replay.state).toBe('go');
    expect(v.board.overall).toBe('ready'); // PRD 4.4: readiness at seq 18 is ready
    expect(v.gates.map((g) => [g.key, g.status])).toEqual([['g2', 'upcoming']]);
    expect(v.schedule.launch_date).toBe('2027-04-12');
    expect(v.meeting).toMatchObject({ open: false, decision: { outcome: 'conditional_go', readiness: 'ready' } });
    const slip = await launchSlip(f.ctx.get('p.bram')!, id, { kind: 'duration', task: 'legal.review', days: 9 }, { now: noon('2027-04-08') });
    // By hand (PRD 9.1, as of 2027-04-08): pmm.brief done 04-06, ready 04-07; legal.review starts at today 04-08 and
    // takes 9 days, ready 04-17; L 04-12, so slack -5 and the launch must move 5 days.
    expect([slip.earliest_launch, slip.launch_must_move_days]).toEqual(['2027-04-17', 5]);
    await expect(launchSlip(f.ctx.get('p.bram')!, id, { kind: 'nope' }, { now: noon('2027-04-08') })).rejects.toBeInstanceOf(Refused);
  });
});

describe('the event log is append-only (exit criterion 2)', () => {
  it('the trigger refuses UPDATE and DELETE of an event and a document version; deleting the org still cascades', async () => {
    const f = await org('trigger');
    const id = await cast(f, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 5));
    await expect(db.launchEvent.updateMany({ where: { launchId: id }, data: { code: 'OK' } })).rejects.toThrow(/LaunchEvent is append-only/);
    await expect(db.launchEvent.deleteMany({ where: { launchId: id } })).rejects.toThrow(/LaunchEvent is append-only/);
    await expect(db.launch.delete({ where: { id } })).rejects.toThrow(/Launch is append-only/);
    await expect(db.launchTemplateVersion.updateMany({ where: { orgId: f.o.id }, data: { sha256: 'x' } })).rejects.toThrow(/LaunchTemplateVersion is append-only/);
    await expect(db.launchConfigVersion.deleteMany({ where: { orgId: f.o.id } })).rejects.toThrow(/LaunchConfigVersion is append-only/);
    await expect(db.launch.updateMany({ where: { id }, data: { policyVersion: 2 } })).rejects.toThrow(/Launch is append-only/);
    await expect(db.launchPerson.updateMany({ where: { launchId: id }, data: { role: 'lead' } })).rejects.toThrow(/LaunchPerson is append-only/);
    expect(await db.launchEvent.count({ where: { launchId: id } })).toBe(5);
    await db.org.delete({ where: { id: f.o.id } });
    expect([await db.launchEvent.count(), await db.launch.count(), await db.launchTemplateVersion.count(), await db.launchConfigVersion.count(), await db.launchPerson.count()]).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('appends to one launch are serialised (D-055)', () => {
  it('two events sent at once get consecutive seqs, both stored', async () => {
    const f = await org('race');
    const id = await cast(f, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 2));
    const imani = f.ctx.get('p.imani')!;
    const pmm = { workstream: 'pmm', role: 'A', people: [f.id.get('p.bram')!] };
    const legal = { workstream: 'legal', role: 'A', people: [f.id.get('p.ines')!] };
    const both = await Promise.all([appendEvent(imani, id, 'set_raci', pmm, { now: noon('2027-03-01') }), appendEvent(imani, id, 'set_raci', legal, { now: noon('2027-03-01') })]);
    expect(both.map((r) => r.seq).sort()).toEqual([3, 4]);
    expect(both.map((r) => r.code)).toEqual(['OK', 'OK']);
    expect((await db.launchEvent.findMany({ where: { launchId: id }, orderBy: { seq: 'asc' } })).map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });
});

describe('org scoping (exit criterion 4)', () => {
  it("another org's launch is notFound, the same answer as an id that does not exist; nothing is written", async () => {
    const a = await org('scope-a');
    const b = await org('scope-b');
    const bLaunch = await cast(b, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 2));
    const missing = '00000000-0000-4000-8000-00000000dead';
    const imani = a.ctx.get('p.imani')!;
    await actAs(imani.userId, a.o.slug); // the action reads the signed-in session: sign back in as A's lead
    for (const target of [bLaunch, missing]) {
      await expect(launchView(imani, target)).rejects.toMatchObject({ kind: 'notFound' });
      await expect(launchSlip(imani, target, { kind: 'launch_date', date: '2027-09-01' })).rejects.toMatchObject({ kind: 'notFound' });
      await expect(appendEvent(imani, target, 'submit_plan', {})).rejects.toMatchObject({ kind: 'notFound' });
      await expect(submitPlan(a.o.slug, { launchId: target })).rejects.toMatchObject({ kind: 'notFound' });
    }
    expect(await db.launchEvent.count({ where: { launchId: bLaunch } })).toBe(2);
  });

  it("the database refuses an event or a named person whose org is not its launch's org (D-069)", async () => {
    // Defence in depth under the store's org-scoped lookups: a foreign-key check skips RLS, so without a composite key
    // a row with orgId A could point at org B's launch, and the append-only trigger would then block deleting org B.
    const a = await org('fk-a');
    const b = await org('fk-b');
    const bLaunch = await cast(b, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 1));
    const actor = a.id.get('p.imani')!;
    await expect(
      db.launchEvent.create({ data: { orgId: a.o.id, launchId: bLaunch, seq: 2, on: new Date('2027-03-01'), at: new Date(), actorUserId: actor, type: 'submit_plan', payload: {}, code: 'OK', details: [] } }),
    ).rejects.toThrow();
    await expect(db.launchPerson.create({ data: { orgId: a.o.id, launchId: bLaunch, userId: actor, role: 'sponsor' } })).rejects.toThrow();
    expect(await db.launchEvent.count({ where: { orgId: a.o.id } })).toBe(0);
    expect(await db.launchPerson.count({ where: { orgId: a.o.id } })).toBe(0);
    await db.org.delete({ where: { id: b.o.id } });
    expect(await db.launch.count({ where: { orgId: b.o.id } })).toBe(0);
  });

  it('a person named in a role must be a member of the org; a member of another org is notFound like a missing id', async () => {
    const a = await org('people-a');
    const b = await org('people-b');
    const id = await cast(a, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 2));
    const imani = a.ctx.get('p.imani')!;
    for (const who of [b.id.get('p.bram')!, '00000000-0000-4000-8000-00000000beef']) {
      await expect(appendEvent(imani, id, 'set_raci', { workstream: 'pmm', role: 'A', people: [who] })).rejects.toMatchObject({ kind: 'notFound' });
      await expect(createLaunch(imani, { templateKey: 'mini-launch', name: 'X', kind: 'product', launchDate: '2027-09-01', sponsor: who, approver: a.id.get('p.wen')! })).rejects.toMatchObject({ kind: 'notFound' });
    }
    expect(await db.launchEvent.count({ where: { launchId: id } })).toBe(2);
    expect(await db.launch.count({ where: { orgId: a.o.id } })).toBe(1);
  });

  it('the scorekeeper role has no launch access (PRD 13)', async () => {
    const a = await org('scorer');
    const id = await cast(a, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 1));
    const sk = await actAs((await addMember(a.o.id, 'scorekeeper', 'sk@scorer.example.test')).id, 'scorer');
    await expect(launchView(sk, id)).rejects.toBeInstanceOf(Refused);
    await expect(appendEvent(sk, id, 'submit_plan', {})).rejects.toBeInstanceOf(Refused);
    const member = a.ctx.get('p.bram')!;
    await expect(uploadTemplate(member, mini)).rejects.toThrow(/owner or admin/);
    await expect(saveConfig(member, 'edge', { utc_offset_minutes: 0 })).rejects.toThrow(/owner or admin/);
  });

  it('the launch actions are discovered by the invariant harness (exit criterion 5 runs them through INV-01 to 04 and 22)', async () => {
    const names = (await discover()).filter((x) => x.file.includes('launches/actions')).map((x) => x.name).sort();
    expect(names).toEqual(
      ['cancelLaunch', 'castVote', 'closeLaunch', 'createLaunch', 'decide', 'holdLaunch', 'markLaunched', 'meetCondition', 'moveLaunchDate', 'openDecision', 'openReadiness', 'resumeLaunch', 'saveLaunchConfig', 'setRaci', 'submitPlan', 'updateTask', 'uploadTemplate'],
    );
  });
});

describe('templates and configuration are versioned and audited (PRD 12, PHASE-2-PLAN decision 3)', () => {
  it('an upload is validated, stored as the next version with the SHA-256 of its canonical JSON, and audited', async () => {
    const a = await org('tpl');
    const imani = a.ctx.get('p.imani')!;
    await expect(uploadTemplate(imani, { ...mini, version: 2 })).rejects.toThrow(/version 1/);
    const v1 = await uploadTemplate(imani, mini);
    const v2 = await uploadTemplate(imani, { ...mini, version: 2, note: 'second' });
    expect([v1.version, v2.version]).toEqual([1, 2]);
    const { createHash } = await import('node:crypto');
    expect(v1.sha256).toBe(createHash('sha256').update(canonical(mini), 'utf8').digest('hex'));
    const audited = await db.auditEvent.findMany({ where: { orgId: a.o.id, action: 'launch.template.uploaded' }, orderBy: { id: 'asc' } });
    expect(audited.map((e) => e.data)).toEqual([
      { key: 'mini-launch', version: 1, sha256: v1.sha256, source: 'upload' },
      { key: 'mini-launch', version: 2, sha256: v2.sha256, source: 'upload' },
    ]);
    const cyclic = { ...mini, version: 3, tasks: mini.tasks.map((t: Any) => (t.key === 'pmm.brief' ? { ...t, depends_on: ['legal.review'] } : t)) };
    await expect(uploadTemplate(imani, cyclic)).rejects.toThrow(/CYCLE/);
    await expect(uploadTemplate(imani, { nope: true })).rejects.toBeInstanceOf(Refused);
    await actAs(imani.userId, a.o.slug); // the action reads the signed-in session (an admin)
    expect(await uploadTemplateAction(a.o.slug, { doc: '{not json' })).toEqual({ error: 'That is not valid JSON.' });
    expect(await db.launchTemplateVersion.count({ where: { orgId: a.o.id } })).toBe(2);
  });

  it('a launch keeps the template and policy versions it pinned when a newer one is saved', async () => {
    const a = await org('pin');
    const events = golden.find((c) => c.id === 'LC-01')!.input.events;
    const id = await cast(a, events);
    const before = await launchView(a.ctx.get('p.imani')!, id, { now: noon('2027-06-01') });
    await saveConfig(a.ctx.get('p.imani')!, 'decision_policy', { ...config.policy, require_all_votes: false });
    await uploadTemplate(a.ctx.get('p.imani')!, { ...mini, version: 2, note: 'changed' });
    const after = await launchView(a.ctx.get('p.imani')!, id, { now: noon('2027-06-01') });
    expect(canonical(after.replay)).toBe(canonical(before.replay));
    expect(after.launch).toMatchObject({ templateVersion: 1, policyVersion: 1 });
    await expect(saveConfig(a.ctx.get('p.imani')!, 'readiness_rules', { severity: {} })).rejects.toBeInstanceOf(Refused);
  });
});

describe('the day at the edge (PHASE-2-PLAN decision 1, D-042)', () => {
  it('turns an instant into a day at a fixed offset, on both sides of midnight', () => {
    expect(dayAt(new Date('2027-03-02T05:59:00Z'), -360)).toBe('2027-03-01');
    expect(dayAt(new Date('2027-03-02T06:00:00Z'), -360)).toBe('2027-03-02');
    expect(dayAt(new Date('2027-03-01T23:59:00Z'), 0)).toBe('2027-03-01');
    expect(dayAt(new Date('2027-03-01T14:00:00Z'), 600)).toBe('2027-03-02');
  });

  it("uses the org's saved offset, 0 until one is saved; a bad offset is refused", async () => {
    const a = await org('edge');
    const imani = a.ctx.get('p.imani')!;
    const first = await createLaunch(imani, { templateKey: 'mini-launch', name: 'Edge', kind: 'product', launchDate: '2027-09-01', sponsor: a.id.get('p.odile')!, approver: a.id.get('p.wen')! }, { now: new Date('2027-03-02T03:00:00Z') });
    expect((await launchView(imani, first.launchId!, { now: new Date('2027-03-02T03:00:00Z') })).trail[0]!.on).toBe('2027-03-02');
    await saveConfig(imani, 'edge', { utc_offset_minutes: -360 });
    const r = await appendEvent(imani, first.launchId!, 'submit_plan', {}, { now: new Date('2027-03-03T03:00:00Z') });
    expect([r.on, r.code]).toEqual(['2027-03-02', 'OK']);
    await expect(saveConfig(imani, 'edge', { utc_offset_minutes: 2000 })).rejects.toBeInstanceOf(Refused);
  });

  it('a refused create writes no launch, only an audit row (D-047)', async () => {
    const a = await org('refused');
    const imani = a.ctx.get('p.imani')!;
    const r = await createLaunch(imani, { templateKey: 'mini-launch', name: 'Late', kind: 'product', launchDate: '2027-03-01', sponsor: a.id.get('p.odile')!, approver: a.id.get('p.wen')! }, { now: noon('2027-03-01') });
    expect(r).toEqual({ launchId: null, code: 'PRECONDITION_FAILED', details: [{ code: 'NEW_DATE_INVALID', items: [] }] });
    expect(await db.launch.count({ where: { orgId: a.o.id } })).toBe(0);
    expect(await db.auditEvent.count({ where: { orgId: a.o.id, action: 'launch.create_refused' } })).toBe(1);
  });
});
