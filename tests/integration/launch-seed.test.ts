// PHASE-4-PLAN 4.1 and 4.2, exit criterion 1: `npm run seed:launch` writes the Quobble & Fenn demo through the launch
// store, a second run adds no row, it refuses a cloud database (as scripts/seed-demo.ts does) and runs only in demo
// mode. Read back through the store, each seeded launch equals the values derived by hand in fixtures/demo/DERIVATION.md
// (the same `expect` that `npm run launch:demo` and tests/launch/demo-seed.test.ts check against the engines).
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// env.ts parses process.env at import; the seed and the pinned day need demo mode, as the demo server runs.
vi.hoisted(() => { process.env.DEMO_MODE = '1'; });

import { launchList, launchSlip, launchView } from '@/app/o/[org]/launches/store';
import { dbSystem as db } from '@/core/db/system'; // fixtures run as the owner role (RLS enforce leg)
import { canonical } from '@/lib/launch';
import { compare, demo } from '../../scripts/launch/demo';
import { seedLaunch } from '../../scripts/launch/seed';
import { resetAuthTables } from '../helpers/auth';
import { actAs } from '../helpers/org';

beforeEach(resetAuthTables);

const counts = async () => ({
  orgs: await db.org.count({ where: { slug: demo.org.slug } }),
  users: await db.user.count({ where: { isDemo: true } }),
  memberships: await db.membership.count(),
  launches: await db.launch.count(),
  events: await db.launchEvent.count(),
  people: await db.launchPerson.count(),
  templates: await db.launchTemplateVersion.count(),
  configs: await db.launchConfigVersion.count(),
  audit: await db.auditEvent.count(),
});

/** The store's view of one seeded launch, in the shape of the fixture's `expect` (user ids mapped back to `p.` ids). */
async function storeView(slug: string, launchId: string, expectSlip: unknown) {
  const imani = await db.user.findUniqueOrThrow({ where: { email: 'imani.castellan@example.com' } });
  const ctx = await actAs(imani.id, slug);
  const v = await launchView(ctx, launchId);
  const applied = v.trail.filter((t) => t.code === 'OK').length;
  const summary = (s: { earliest_launch: string; slack_days: number; launch_must_move_days: number; critical_path: string[]; late: unknown }) =>
    ({ earliest_launch: s.earliest_launch, slack_days: s.slack_days, launch_must_move_days: s.launch_must_move_days, critical_path: s.critical_path, late: s.late });
  const out: Record<string, unknown> = {
    codes: v.trail.map((t) => t.code),
    details: Object.fromEntries(v.trail.filter((t) => (t.details as unknown[]).length).map((t) => [String(t.seq), t.details])),
    state: v.replay.state,
    launch_date: v.replay.launch_date,
    trail: { events: v.trail.length, applied, refused: v.trail.length - applied },
    readiness: v.board,
    gates: Object.fromEntries(v.gates.map((g) => [g.key, g.status])),
    schedule: summary(v.schedule),
  };
  if (expectSlip) {
    const change = (expectSlip as { change: unknown }).change;
    const s = await launchSlip(ctx, launchId, change);
    out.slip = { change, moved: s.moved, gates_moved: s.gates_moved, ...summary(s) };
  }
  if (v.meeting.votes) out.votes = Object.fromEntries(Object.entries(v.meeting.votes).map(([w, x]) => [w, x.vote]));
  return { v, out };
}

describe('seed:launch', () => {
  it('seeds the demo through the store, and a second run adds no row', async () => {
    const first = await seedLaunch();
    const after = await counts();
    expect(after).toMatchObject({ orgs: 1, users: 9, memberships: 9, launches: 4, events: 58, people: 12 });
    // built-in documents as version 1: both templates, rules, policy; then assist v1 and edge v1 (the pinned day)
    expect(after.templates).toBe(2);
    expect(after.configs).toBe(4);
    expect(first.filter((l) => l.includes('events appended'))).toHaveLength(4);

    const second = await seedLaunch();
    expect(await counts()).toEqual(after);
    expect(second.filter((l) => l.includes('already seeded'))).toHaveLength(4);
  });

  it('each seeded launch, read back through the store on the pinned day, equals the hand derivation', async () => {
    await seedLaunch();
    const list = await launchList(await actAs((await db.user.findUniqueOrThrow({ where: { email: 'imani.castellan@example.com' } })).id, demo.org.slug));
    expect(list).toHaveLength(4);
    const ids = new Map((await db.user.findMany({ where: { isDemo: true } })).map((u: { id: string; email: string }) => [u.id, demo.people.find((p) => p.email === u.email)!.id]));
    for (const l of demo.launches) {
      const name = (l.events[0]!.payload as { name: string }).name;
      const row = list.find((x) => x.name === name)!;
      const { v, out } = await storeView(demo.org.slug, row.id, l.expect.slip);
      expect(v.today, name).toBe(demo.today);
      expect(v.pinned, name).toBe(true);
      expect(v.consistent, name).toBe(true);
      expect(v.launch.templateKey, name).toBe(l.template);
      expect(v.launch.planStart, name).toBe(l.events[0]!.on);
      expect(compare(l.expect, out), name).toEqual([]);
      // every stored event is the fixture's, with user ids for the `p.` ids
      let trail = canonical(v.trail.map((t) => ({ seq: t.seq, on: t.on, actor: t.actorUserId, type: t.type, payload: t.payload })));
      for (const [uid, pid] of ids) trail = trail.replaceAll(`"${uid}"`, `"${pid}"`);
      expect(JSON.parse(trail), name).toEqual(l.events);
    }
  });

  it('writes an audit row for every accepted event and nothing for a refused one', async () => {
    await seedLaunch();
    const accepted = await db.launchEvent.count({ where: { code: 'OK' } });
    expect(accepted).toBe(56);
    expect(await db.auditEvent.count({ where: { action: { startsWith: 'launch.' }, targetType: 'launch' } })).toBe(accepted);
  });

  it('refuses an org that pins a day but has no demo launch, and writes no launch', async () => {
    // The history is dated by each event's own day; under a pin every append would land on the pinned day instead.
    const org = await db.org.create({ data: { slug: demo.org.slug, name: demo.org.name } });
    const doc = { utc_offset_minutes: 0, as_of: '2027-01-01' };
    await db.launchConfigVersion.create({ data: { orgId: org.id, kind: 'edge', version: 1, document: doc, sha256: '0'.repeat(64), createdById: randomUUID() } });
    await expect(seedLaunch()).rejects.toThrow(/already pins a day but has no demo launch/);
    expect(await db.launch.count()).toBe(0);
    expect(await db.launchEvent.count()).toBe(0);
  });

  it('refuses a cloud database', () => {
    const rest = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'VERCEL_ENV' && k !== 'ALLOW_CLOUD_DB')) as NodeJS.ProcessEnv;
    const r = spawnSync('npx', ['tsx', 'scripts/launch/seed.ts'], {
      encoding: 'utf8',
      env: { ...rest, DEMO_MODE: '1', DATABASE_URL: 'postgresql://u:p@ep-x.neon.tech/db', DIRECT_URL: 'postgresql://u:p@ep-x.neon.tech/db' },
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/Refusing a cloud database/);
  });

  it('refuses a database the template guard does not know, before opening it (D-078)', () => {
    const rest = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'VERCEL_ENV' && k !== 'ALLOW_CLOUD_DB')) as NodeJS.ProcessEnv;
    const url = 'postgresql://u:p@db.example.com/db';
    const r = spawnSync('npx', ['tsx', 'scripts/launch/seed.ts'], { encoding: 'utf8', env: { ...rest, DEMO_MODE: '1', DATABASE_URL: url, DATABASE_URL_SYSTEM: url, DIRECT_URL: url } });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/seed:launch refused: DATABASE_URL is not a database on this machine/);
  });

  it('refuses an org with a non-zero UTC offset and no demo launch, and writes no launch (D-074)', async () => {
    const org = await db.org.create({ data: { slug: demo.org.slug, name: demo.org.name } });
    await db.launchConfigVersion.create({ data: { orgId: org.id, kind: 'edge', version: 1, document: { utc_offset_minutes: 60 }, sha256: '0'.repeat(64), createdById: randomUUID() } });
    await expect(seedLaunch()).rejects.toThrow(/has a non-zero UTC offset/);
    expect(await db.launch.count()).toBe(0);
  });

  it('refuses an org a run left half-seeded: launches missing, or a log cut short (D-074)', async () => {
    // Each partial run is a real one: the fixture is cut in memory, seeded, restored, and the seed is run again.
    const launches = demo.launches;
    const missing = launches.splice(1);
    try { await seedLaunch(); } finally { launches.push(...missing); }
    await expect(seedLaunch()).rejects.toThrow(/has 1 of the 4 demo launches: a run stopped part-way/);
    expect(await db.launch.count()).toBe(1);

    await resetAuthTables();
    const last = launches.at(-1)!;
    const tail = last.events.splice(-1);
    try { await seedLaunch(); } finally { last.events.push(...tail); }
    const events = await db.launchEvent.count();
    await expect(seedLaunch()).rejects.toThrow(new RegExp(`has ${last.events.length - 1} of its ${last.events.length} events: a run stopped part-way`));
    expect(await db.launchEvent.count()).toBe(events);
  });

  it('refuses to run outside demo mode, before writing anything', () => {
    const rest = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'DEMO_MODE')) as NodeJS.ProcessEnv;
    const r = spawnSync('npx', ['tsx', 'scripts/launch/seed.ts'], { encoding: 'utf8', env: rest });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/seed:launch refused: seed:launch needs DEMO_MODE=1/);
  });
});
