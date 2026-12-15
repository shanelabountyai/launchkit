import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as actions from '@/app/o/[org]/launches/actions';
import { appendEvent, createLaunch, createOptions, launchDocuments, launchSlip, launchView, saveConfig } from '@/app/o/[org]/launches/store';
import { AuthzError, type OrgCtx } from '@/core/authz/guards';
import { dbSystem as db } from '@/core/db/system'; // fixtures run as the owner role (RLS enforce leg)
import { env } from '@/core/env';
import { Refused } from '@/core/errors';
import type { Role } from '@/generated/prisma/enums';
import { canonical } from '@/lib/launch';
import { resetAuthTables } from '../helpers/auth';
import { actAs, addMember, makeOrg } from '../helpers/org';

// PHASE-3-PLAN 3.1 to 3.7 and the run prompt's "integration tests for each action (including a cross-org refusal for
// each)". LC-01 and LC-02 (PRD 4.4) are cast through the 15 server actions the pages post to, as the people the PRD
// names, with the org's day pinned to the PRD's day by its `edge` document (D-057). The codes must be the golden ones.

// A pinned day is honoured only in demo mode (D-067), as on the e2e server; each test runs in demo mode unless it says.
type Mutable = { AI_ENABLED?: string; DEMO_MODE?: string };
const demoWas = env.DEMO_MODE;
beforeEach(async () => {
  await resetAuthTables();
  (env as Mutable).DEMO_MODE = '1';
});
afterEach(() => {
  (env as Mutable).DEMO_MODE = demoWas;
});

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const golden: { id: string; input: Any; expect: Any }[] = read('fixtures/golden/lifecycle.json').cases;
const edge = read('config/launchkit/edge.json');
const PEOPLE: [string, Role][] = [['p.imani', 'admin'], ['p.odile', 'member'], ['p.wen', 'member'], ['p.bram', 'member'], ['p.ines', 'member'], ['p.sam', 'scorekeeper']];

async function org(slug: string) {
  const o = await makeOrg(slug);
  const id = new Map<string, string>();
  for (const [name, role] of PEOPLE) id.set(name, (await addMember(o.id, role, `${name.slice(2)}@${slug}.example.test`)).id);
  const toIds = (v: unknown) => {
    let s = canonical(v);
    for (const [name, uid] of id) s = s.replaceAll(`"${name}"`, `"${uid}"`);
    return JSON.parse(s);
  };
  /** Sign in as `name` and return their guard context (actions read the signed-in session). */
  const as = (name: string): Promise<OrgCtx> => actAs(id.get(name)!, slug);
  /** Pin the org's day (D-057), as the lead; the next append and read use it. */
  const pin = async (day: string) => saveConfig(await as('p.imani'), 'edge', { ...edge, as_of: day });
  return { o, slug, id, toIds, as, pin };
}

type Org = Awaited<ReturnType<typeof org>>;

/** One golden event through the action the page posts to. */
async function post(f: Org, launchId: string, e: Any) {
  const p = f.toIds(e.payload);
  const L = { launchId };
  const s = f.slug;
  switch (e.type) {
    case 'submit_plan': return actions.submitPlan(s, L);
    case 'set_raci': return actions.setRaci(s, { ...L, workstream: p.workstream, role: p.role, people: p.people });
    case 'open_readiness': return actions.openReadiness(s, L);
    case 'update_task': return actions.updateTask(s, { ...L, task: p.task, status: p.status, remainingDays: p.remaining_days === undefined ? undefined : String(p.remaining_days), note: p.note });
    case 'move_launch_date': return actions.moveLaunchDate(s, { ...L, newDate: p.new_date });
    case 'open_decision': return actions.openDecision(s, L);
    case 'vote': return actions.castVote(s, { ...L, workstream: p.workstream, vote: p.vote, reason: p.reason });
    case 'decide': return actions.decide(s, { ...L, outcome: p.outcome, reason: p.reason, overrideReason: p.override_reason, newLaunchDate: p.new_launch_date, conditions: p.conditions });
    case 'meet_condition': return actions.meetCondition(s, { ...L, condition: p.condition });
    case 'mark_launched': return actions.markLaunched(s, L);
    case 'close': return actions.closeLaunch(s, L);
    case 'hold': return actions.holdLaunch(s, { ...L, reason: p.reason });
    case 'resume': return actions.resumeLaunch(s, L);
    case 'cancel': return actions.cancelLaunch(s, { ...L, reason: p.reason });
    default: throw new Error(`no action for ${e.type}`);
  }
}

/** Cast a golden case's events through the actions; returns the launch id. */
async function castByActions(f: Org, events: Any[]): Promise<string> {
  const [first, ...rest] = events;
  const p = f.toIds(first!.payload);
  await f.pin(first!.on);
  await f.as(first!.actor);
  const created = await actions.createLaunch(f.slug, { templateKey: 'mini-launch', name: p.name, kind: p.kind, launchDate: p.launch_date, sponsor: p.sponsor, approver: p.approver });
  expect(created).toMatchObject({ notice: 'Launch created.', code: 'OK' });
  const launchId = (created as { launchId: string }).launchId;
  for (const e of rest) {
    await f.pin(e.on);
    await f.as(e.actor);
    const r = (await post(f, launchId, e)) as { seq: number; code: string; error?: string; notice?: string };
    expect([r.seq, r.code === 'OK' ? r.notice : r.error]).toEqual([e.seq, r.code === 'OK' ? `Recorded as event ${e.seq}.` : `Not applied: ${r.code}.`]);
  }
  return launchId;
}

describe('every lifecycle action, through the action the page posts to', () => {
  it.each(golden.map((c) => [c.id, c]))('%s cast through the actions gives the golden codes and final state', async (_, c) => {
    const f = await org(`ui-${c.id.toLowerCase()}`);
    const id = await castByActions(f, c.input.events);
    const v = await launchView(await f.as('p.imani'), id);
    expect(v.trail.map((t) => t.code)).toEqual(c.expect.codes);
    expect([v.replay.state, v.replay.launch_date]).toEqual([c.expect.final.state, c.expect.final.launch_date]);
    expect(v.pinned).toBe(true);
    expect(v.today).toBe(c.input.events.at(-1).on);
  }, 120_000);

  it('template upload and configuration save go through their actions; a member is refused (org.update)', async () => {
    const f = await org('ui-docs');
    await f.as('p.imani');
    const mini = read('config/launchkit/templates/mini-launch.v1.json');
    expect(await actions.uploadTemplate(f.slug, { doc: JSON.stringify(mini) })).toMatchObject({ notice: 'mini-launch: version 1.', version: 1 });
    expect(await actions.uploadTemplate(f.slug, { doc: '{' })).toEqual({ error: 'That is not valid JSON.' });
    expect(await actions.saveLaunchConfig(f.slug, { kind: 'edge', doc: JSON.stringify({ utc_offset_minutes: 60 }) })).toMatchObject({ notice: 'edge: version 1.' });
    expect(await actions.saveLaunchConfig(f.slug, { kind: 'edge', doc: JSON.stringify({ utc_offset_minutes: 0, as_of: '2027-02-30' }) })).toEqual({ error: 'That is not a valid edge document.' });
    await f.as('p.bram');
    await expect(actions.uploadTemplate(f.slug, { doc: JSON.stringify(mini) })).rejects.toBeInstanceOf(AuthzError);
    await expect(actions.saveLaunchConfig(f.slug, { kind: 'edge', doc: JSON.stringify(edge) })).rejects.toBeInstanceOf(AuthzError);
    await expect(actions.createLaunch(f.slug, { templateKey: 'mini-launch', name: 'X', kind: 'product', launchDate: '2027-09-01', sponsor: f.id.get('p.wen')!, approver: f.id.get('p.wen')! })).rejects.toBeInstanceOf(AuthzError);
    expect(await db.launchTemplateVersion.count({ where: { orgId: f.o.id } })).toBe(1);
  });
});

describe('cross-org: every action refuses another org with notFound and writes nothing', () => {
  it('each of the 17 actions, from org A, against org B', async () => {
    const a = await org('xo-a');
    const b = await org('xo-b');
    const bLaunch = await castByActions(b, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 5)); // B in readiness
    const before = { events: await db.launchEvent.count(), launches: await db.launch.count(), docs: await db.launchTemplateVersion.count() + (await db.launchConfigVersion.count()) };
    await a.as('p.imani'); // A's lead, signed in
    const L = { launchId: bLaunch };
    const bPerson = b.id.get('p.bram')!;
    const calls: [string, () => Promise<unknown>][] = [
      ['submitPlan', () => actions.submitPlan(a.slug, L)],
      ['setRaci', () => actions.setRaci(a.slug, { ...L, workstream: 'pmm', role: 'R', people: [] })],
      ['openReadiness', () => actions.openReadiness(a.slug, L)],
      ['updateTask', () => actions.updateTask(a.slug, { ...L, task: 'pmm.brief', note: 'x' })],
      ['moveLaunchDate', () => actions.moveLaunchDate(a.slug, { ...L, newDate: '2027-09-01' })],
      ['openDecision', () => actions.openDecision(a.slug, L)],
      ['castVote', () => actions.castVote(a.slug, { ...L, workstream: 'pmm', vote: 'go' })],
      ['decide', () => actions.decide(a.slug, { ...L, outcome: 'hold', reason: 'x' })],
      ['meetCondition', () => actions.meetCondition(a.slug, { ...L, condition: 'c1' })],
      ['markLaunched', () => actions.markLaunched(a.slug, L)],
      ['closeLaunch', () => actions.closeLaunch(a.slug, L)],
      ['holdLaunch', () => actions.holdLaunch(a.slug, { ...L, reason: 'x' })],
      ['resumeLaunch', () => actions.resumeLaunch(a.slug, L)],
      ['cancelLaunch', () => actions.cancelLaunch(a.slug, { ...L, reason: 'x' })],
      // No launch id: B's member named in A's create, and B's slug from A's lead (not a member of B).
      ['createLaunch', () => actions.createLaunch(a.slug, { templateKey: 'mini-launch', name: 'X', kind: 'product', launchDate: '2027-09-01', sponsor: bPerson, approver: bPerson })],
      ['uploadTemplate', () => actions.uploadTemplate(b.slug, { doc: JSON.stringify(read('config/launchkit/templates/mini-launch.v1.json')) })],
      ['saveLaunchConfig', () => actions.saveLaunchConfig(b.slug, { kind: 'edge', doc: JSON.stringify(edge) })],
    ];
    expect(calls.length).toBe(17);
    for (const [name, call] of calls) await expect(call(), name).rejects.toMatchObject({ kind: 'notFound' });
    const after = { events: await db.launchEvent.count(), launches: await db.launch.count(), docs: await db.launchTemplateVersion.count() + (await db.launchConfigVersion.count()) };
    // A's lead made no copy of a built-in document either: create stops at the people check, before any write.
    expect(after).toEqual(before);
  }, 120_000);

  it('the Phase 3 reads refuse another org the same way', async () => {
    const a = await org('xr-a');
    const b = await org('xr-b');
    const bLaunch = await castByActions(b, golden.find((c) => c.id === 'LC-02')!.input.events.slice(0, 2));
    const imani = await a.as('p.imani');
    await expect(launchView(imani, bLaunch, { assistFor: 'pmm' })).rejects.toMatchObject({ kind: 'notFound' });
    await expect(launchSlip(imani, bLaunch, { kind: 'duration', task: 'pmm.brief', days: 4 })).rejects.toMatchObject({ kind: 'notFound' });
    // A's documents list holds no row of B's (B pinned its day and copied in its built-in documents; A did nothing).
    const docs = await launchDocuments(imani);
    expect(docs.templates.flatMap((t) => t.versions)).toEqual([]);
    expect(docs.configs.flatMap((c) => c.versions)).toEqual([]);
    expect(docs.templates.every((t) => t.builtIn) && docs.configs.every((c) => c.builtIn)).toBe(true);
  });
});

describe('Phase 3 reads', () => {
  it('a pinned day (D-057) is the day of every append and read, and says so; a malformed one is refused', async () => {
    const f = await org('pin');
    await f.pin('2027-03-01');
    const imani = await f.as('p.imani');
    const r = await createLaunch(imani, { templateKey: 'mini-launch', name: 'Pinned', kind: 'product', launchDate: '2027-04-12', sponsor: f.id.get('p.odile')!, approver: f.id.get('p.wen')! });
    const v = await launchView(imani, r.launchId!);
    expect([v.today, v.pinned, v.launch.planStart, v.trail[0]!.on]).toEqual(['2027-03-01', true, '2027-03-01', '2027-03-01']);
    await expect(saveConfig(imani, 'edge', { ...edge, as_of: '2027-02-30' })).rejects.toBeInstanceOf(Refused);
    await saveConfig(imani, 'edge', edge); // no as_of: back to the clock
    expect((await launchView(imani, r.launchId!)).pinned).toBe(false);
  });

  it('outside demo mode a pinned day is refused on save and ignored on read (D-067)', async () => {
    const f = await org('pin-off');
    await f.pin('2027-03-01'); // saved while demo mode is on
    const imani = await f.as('p.imani');
    const r = await createLaunch(imani, { templateKey: 'mini-launch', name: 'Pinned', kind: 'product', launchDate: '2027-04-12', sponsor: f.id.get('p.odile')!, approver: f.id.get('p.wen')! });
    (env as Mutable).DEMO_MODE = undefined;
    await expect(saveConfig(imani, 'edge', { ...edge, as_of: '2027-05-01' })).rejects.toThrow(/only for demo mode/);
    await expect(actions.saveLaunchConfig(f.slug, { kind: 'edge', doc: JSON.stringify({ ...edge, as_of: '2027-05-01' }) })).resolves.toHaveProperty('error');
    // The stored pin is ignored: the clock's day (today, before 2027) is used, and the last accepted day (2027-03-01)
    // still holds reads at or after it (D-049); nothing says "pinned".
    const v = await launchView(imani, r.launchId!);
    expect([v.pinned, v.today]).toEqual([false, '2027-03-01']);
    const e = await appendEvent(imani, r.launchId!, 'submit_plan', {});
    expect(e.on).not.toBe('2027-03-01');
  });

  it('the viewer sees the events the engine would not refuse for their role or the state (LC-01 by seq 12, 13, 18)', async () => {
    const f = await org('viewer');
    const events = golden.find((c) => c.id === 'LC-01')!.input.events;
    const id = await castByActions(f, events.filter((e: Any) => e.seq <= 12)); // readiness, pmm.brief done 2027-04-06
    const view = async (who: string) => (await launchView(await f.as(who), id)).viewer;

    const imani = await view('p.imani');
    expect(imani.roles).toEqual(['lead']);
    expect(imani.events).toEqual(['set_raci', 'move_launch_date', 'open_decision', 'hold']);
    expect(imani.update).toEqual(['pmm', 'legal']); // the lead may update any task
    expect((await view('p.odile')).events).toEqual(['hold', 'cancel']);
    const bram = await view('p.bram');
    expect([bram.roles, bram.events, bram.update, bram.vote]).toEqual([['A of pmm'], [], ['pmm'], []]);
    expect((await view('p.ines')).update).toEqual(['legal']);

    await f.pin('2027-04-08');
    await f.as('p.imani');
    await actions.openDecision(f.slug, { launchId: id });
    expect((await view('p.bram')).vote).toEqual(['pmm']);
    expect((await view('p.wen')).events).toEqual(['decide']);
    expect((await view('p.imani')).events).toEqual(['hold']);

    for (const e of events.filter((x: Any) => x.seq >= 14 && x.seq <= 18)) {
      await f.as(e.actor);
      await post(f, id, e);
    }
    const lead = await view('p.imani');
    expect(lead.events).toEqual(['move_launch_date', 'mark_launched', 'hold']); // mark_launched before L still shows: its precondition is checked on submit
    expect(lead.meet).toEqual(['c1']);
    expect((await view('p.ines')).meet).toEqual(['c1']);
    expect((await view('p.bram')).meet).toEqual([]);
  }, 120_000);

  it('names come from the members; the create form never offers the scorekeeper; createOptions needs org.update', async () => {
    const f = await org('names');
    const imani = await f.as('p.imani');
    const o = await createOptions(imani);
    expect(o.templates).toEqual(['mini-launch', 'product-launch']);
    expect(o.members.map((m) => m.label)).toEqual(['imani@names.example.test', 'odile@names.example.test', 'wen@names.example.test', 'bram@names.example.test', 'ines@names.example.test']);
    await expect(createOptions(await f.as('p.bram'))).rejects.toThrow(/owner or admin/);
  });

  it('the slip simulator refuses an unknown or a done task in words, and writes nothing', async () => {
    const f = await org('slip');
    const events = golden.find((c) => c.id === 'LC-01')!.input.events;
    const id = await castByActions(f, events.filter((e: Any) => e.seq <= 12)); // pmm.brief done on 2027-04-06
    const bram = await f.as('p.bram');
    const n = await db.launchEvent.count({ where: { launchId: id } });
    await expect(launchSlip(bram, id, { kind: 'duration', task: 'pmm.brief', days: 4 })).rejects.toThrow(/task is done/);
    await expect(launchSlip(bram, id, { kind: 'duration', task: 'pmm.nope', days: 4 })).rejects.toThrow(/not in this launch/);
    // By hand (PRD 9.1, as of 2027-04-06): pmm.brief done 04-06, ready 04-07; legal.review starts 04-07 and takes 9
    // days, ready 04-16; L 04-12, so the launch must move 4 days.
    await expect(launchSlip(bram, id, { kind: 'duration', task: 'legal.review', days: 9 })).resolves.toMatchObject({ earliest_launch: '2027-04-16', launch_must_move_days: 4 });
    expect(await db.launchEvent.count({ where: { launchId: id } })).toBe(n);
  }, 60_000);

  describe('the assist (PRD 14, PHASE-3-PLAN decision 4)', () => {
    const was = env.AI_ENABLED;
    afterEach(() => {
      (env as Mutable).AI_ENABLED = was;
    });

    it('is off until the org saves an assist document, off again with AI_ENABLED=0, and labelled by its source', async () => {
      const f = await org('assist');
      await f.pin('2027-02-01');
      const imani = await f.as('p.imani');
      const r = await createLaunch(imani, { templateKey: 'product-launch', name: 'Web draft', kind: 'product', launchDate: '2027-03-15', sponsor: f.id.get('p.odile')!, approver: f.id.get('p.wen')! });
      const id = r.launchId!;
      await actions.submitPlan(f.slug, { launchId: id });
      await actions.updateTask(f.slug, { launchId: id, task: 'web.page_build', status: 'done', note: 'Page build finished on time.' });
      await actions.updateTask(f.slug, { launchId: id, task: 'web.qa', note: 'QA starts Monday after copy lock.' });

      expect((await launchView(imani, id, { assistFor: 'web' })).assist).toEqual({ enabled: false });
      await saveConfig(imani, 'assist', read('config/launchkit/assist.json'));
      // AI-01's input: the fake model's stored response passes the checks.
      expect((await launchView(imani, id, { assistFor: 'web' })).assist).toMatchObject({
        enabled: true,
        draft: { source: 'fake_model', rejected: null, text: 'Web finished the page build; QA starts Monday once copy is locked. 1 of 2 tasks done.' },
      });
      // No stored response for pmm's prompt: the template summary (AI-03's shape).
      expect((await launchView(imani, id, { assistFor: 'pmm' })).assist).toMatchObject({
        enabled: true,
        draft: { source: 'template', rejected: 'NO_RESPONSE', text: 'Product marketing: 0 of 2 tasks done, 0 blocked.\nNo owner notes.' },
      });
      (env as Mutable).AI_ENABLED = '0';
      expect((await launchView(imani, id, { assistFor: 'web' })).assist).toEqual({ enabled: false });
      // The draft set nothing: the board is the same with the assist on or off.
      expect((await launchView(imani, id)).board).toEqual((await launchView(imani, id, { assistFor: 'web' })).board);
    }, 60_000);
  });
});
