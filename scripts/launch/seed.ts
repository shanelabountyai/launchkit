import { pathToFileURL } from 'node:url';
import { appendEvent, createLaunch, saveConfig } from '@/app/o/[org]/launches/store';
import type { OrgCtx } from '@/core/authz/guards';
import { sealSecret } from '@/core/auth/secret-box';
import { now } from '@/core/clock';
import { db } from '@/core/db'; // importing it is what refuses a cloud database (INV-18, INV-27)
import { withOrg } from '@/core/db/rls';
import { env } from '@/core/env';
import type { EventType } from '@/lib/launch';
import assistDefault from '../../config/launchkit/assist.json';
import edgeDefault from '../../config/launchkit/edge.json';
import { DEMO_TOTP_SECRET } from '../seed-demo';
import { type DemoLaunch, demo } from './demo';
import { nonLocalDatabase } from './local-db';

// `npm run seed:launch` (PHASE-4-PLAN 4.1): the Quobble & Fenn demo org, its nine invented people on example.com as
// `isDemo` users (so /demo can sign each of them in, PHASE-4-PLAN decision 1 (a)), and the four launches of
// fixtures/demo/launches.json, each appended event by event through the launch store on the day the fixture names. The
// store replays the log and stores each result code; nothing derived is written here (CLAUDE.md non-negotiable 3). Each
// stored code is checked against the hand-derived one. The built-in templates, readiness rules and decision policy are
// copied in as version 1 by the store on the first create (D-043); the seed then saves the illustrative assist document
// and an `edge` document that pins the demo's day (PHASE-4-PLAN decision 2 (a); honoured only while DEMO_MODE=1, D-067).
//
// Idempotent: a second run adds no row (it rewrites the people's names and demo TOTP fields, as seed-demo.ts does). It refuses
// a cloud database (the guard in `@/core/db`, as scripts/seed-demo.ts does) and any other database not on this machine
// (local-db.ts, D-078), refuses to run without DEMO_MODE=1, and refuses a half-seeded org rather than guess.

const MINUTE = 60_000;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

export class SeedRefused extends Error {}

/** A guard context for one demo person, as requireOrg would build it after a /demo sign-in (MFA passed). */
function ctxFor(orgId: string, slug: string, p: { userId: string; email: string; role: OrgCtx['role'] }): OrgCtx {
  const at = now();
  return {
    userId: p.userId, orgId, slug, role: p.role,
    session: { hash: 'seed-launch', userId: p.userId, email: p.email, authAt: at, mfaAt: at, mfaOrgId: null, totpEnrolled: p.role !== 'member', isDemo: true, method: 'demo' },
  };
}

/** The org and its people. One org only, so no system client (INV-32): Org and User carry no org policy, and each
 *  membership is written inside `withOrg`, as the app role under RLS enforce needs. */
async function upsertPeople() {
  const org = await db.org.upsert({ where: { slug: demo.org.slug }, create: { slug: demo.org.slug, name: demo.org.name }, update: {} });
  const ids = new Map<string, { userId: string; email: string; role: OrgCtx['role'] }>();
  for (const p of demo.people) {
    const mfa = p.role !== 'member'; // owners and admins are TOTP-enrolled, as the guard requires (scripts/seed-demo.ts)
    const data = {
      isDemo: true,
      name: p.name,
      ...(mfa && { totpSecretSealed: sealSecret(DEMO_TOTP_SECRET, 'totp'), totpEnrolledAt: now(), totpLastStep: null }),
    };
    const user = await db.user.upsert({ where: { email: p.email }, create: { email: p.email, ...data }, update: data });
    await withOrg({ orgId: org.id }, (tx) =>
      tx.membership.upsert({
        where: { orgId_userId: { orgId: org.id, userId: user.id } },
        create: { orgId: org.id, userId: user.id, role: p.role },
        update: { role: p.role },
      }),
    );
    ids.set(p.id, { userId: user.id, email: p.email, role: p.role });
  }
  return { orgId: org.id, ids };
}

/** The fixture's `p.<name>` ids in a payload, as user ids. */
function withUserIds(payload: Record<string, unknown>, ids: Map<string, { userId: string }>): Record<string, unknown> {
  let s = JSON.stringify(payload);
  for (const [id, u] of ids) s = s.replaceAll(`"${id}"`, `"${u.userId}"`);
  return JSON.parse(s);
}

/** Casts one launch's events through the store, one at a time, each on its own day at noon UTC; returns the launch id. */
async function seedOne(l: DemoLaunch, ctx: Map<string, OrgCtx>, ids: Map<string, { userId: string }>): Promise<string> {
  const codes = l.expect.codes as string[];
  const [first, ...rest] = l.events;
  if (!first || first.type !== 'create') throw new Error(`${l.key}: the first event must be create`);
  const p = withUserIds(first.payload, ids) as { name: string; kind: string; launch_date: string; sponsor: string; approver: string };
  const created = await createLaunch(
    ctx.get(first.actor)!,
    { templateKey: l.template, name: p.name, kind: p.kind, launchDate: p.launch_date, sponsor: p.sponsor, approver: p.approver },
    { now: noon(first.on) },
  );
  if (!created.launchId) throw new Error(`${l.key} #1: create was refused (${created.code})`);
  for (const e of rest) {
    // One minute apart per seq after noon UTC (still the same day), so the trail's stored instants keep the order.
    const at = new Date(noon(e.on).getTime() + e.seq * MINUTE);
    const r = await appendEvent(ctx.get(e.actor)!, created.launchId, e.type as EventType, withUserIds(e.payload, ids), { now: at });
    if (r.seq !== e.seq || r.on !== e.on || r.code !== codes[e.seq - 1]) {
      throw new Error(`${l.key} #${e.seq}: stored seq ${r.seq} on ${r.on} with ${r.code}; the hand derivation says seq ${e.seq} on ${e.on} with ${codes[e.seq - 1]}`);
    }
  }
  return created.launchId;
}

export async function seedLaunch(): Promise<string[]> {
  if (env.DEMO_MODE !== '1') throw new SeedRefused('seed:launch needs DEMO_MODE=1: the demo pins its day in the edge document, which is honoured only in demo mode (D-067).');
  const remote = nonLocalDatabase(process.env);
  if (remote) throw new SeedRefused(`${remote} is not a database on this machine, and the demo owner's TOTP secret is public. Set ALLOW_CLOUD_DB=1 to seed it deliberately (D-078).`);
  const { orgId, ids } = await upsertPeople();
  const ctx = new Map([...ids].map(([id, p]) => [id, ctxFor(orgId, demo.org.slug, p)]));
  const lead = ctx.get('p.imani')!;
  const names = demo.launches.map((l) => (l.events[0]!.payload as { name: string }).name);
  const printed = [`org ${demo.org.slug} (${demo.org.name}), ${demo.people.length} demo people:`, ...demo.people.map((p) => `  ${p.email}  ${p.role}  ${p.persona}`)];

  const existing: { id: string; name: string; events: number }[] = await withOrg({ orgId }, async (tx) => {
    const rows: { id: string; name: string }[] = await tx.launch.findMany({ where: { orgId, name: { in: names } }, select: { id: true, name: true } });
    return Promise.all(rows.map(async (r) => ({ ...r, events: await tx.launchEvent.count({ where: { orgId, launchId: r.id } }) })));
  });
  /** The org's latest document of a configuration kind, or null. */
  const latestDoc = (kind: string): Promise<{ document: unknown } | null> =>
    withOrg({ orgId }, (tx) => tx.launchConfigVersion.findFirst({ where: { orgId, kind }, orderBy: { version: 'desc' }, select: { document: true } }));
  const reset = `Delete the org to re-seed (DELETE FROM "Org" WHERE slug = '${demo.org.slug}'; its launches and events go with it).`;

  if (existing.length === 0) {
    const edge = await latestDoc('edge');
    if (edge && (edge.document as { as_of?: string }).as_of) throw new SeedRefused(`${demo.org.slug} already pins a day but has no demo launch, so the history cannot be dated. ${reset}`);
    // The events are dated at noon UTC; a non-zero org offset would move some of them to another day.
    if (edge && ((edge.document as { utc_offset_minutes?: number }).utc_offset_minutes ?? 0) !== 0) throw new SeedRefused(`${demo.org.slug} has a non-zero UTC offset; the demo history is dated in UTC. ${reset}`);
    for (const l of demo.launches) {
      const id = await seedOne(l, ctx, ids);
      printed.push(`launch "${names[demo.launches.indexOf(l)]}" ${id}: ${l.events.length} events appended`);
    }
  } else if (existing.length < demo.launches.length) {
    throw new SeedRefused(`${demo.org.slug} has ${existing.length} of the ${demo.launches.length} demo launches: a run stopped part-way. ${reset}`);
  } else {
    for (const l of demo.launches) {
      const name = names[demo.launches.indexOf(l)]!;
      const row = existing.find((x) => x.name === name);
      if (!row) throw new SeedRefused(`${demo.org.slug} has launches with demo names but not "${name}". ${reset}`);
      if (row.events < l.events.length) throw new SeedRefused(`"${name}" has ${row.events} of its ${l.events.length} events: a run stopped part-way. ${reset}`);
      printed.push(`launch "${name}" ${row.id}: already seeded (${row.events} events; nothing appended)`);
    }
  }

  // The illustrative assist document (so the workstream pages show the labelled draft, D-062) and the pinned day.
  if (!(await latestDoc('assist'))) {
    await saveConfig(lead, 'assist', assistDefault);
    printed.push('assist document saved (the illustrative one; FakeModel or the template summary, labelled)');
  }
  const edge = await latestDoc('edge');
  if ((edge?.document as { as_of?: string } | undefined)?.as_of !== demo.today) {
    await saveConfig(lead, 'edge', { ...((edge?.document as object | undefined) ?? edgeDefault), as_of: demo.today });
  }
  printed.push(`day pinned: ${demo.today} (edge as_of, honoured only while DEMO_MODE=1)`);
  return printed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const lines = await seedLaunch();
    console.log(`Seeded the launch demo. Sign in at /demo (DEMO_MODE=1), then open ${demo.org.name}:\n  ${lines.join('\n  ')}`);
    console.log(`TOTP secret for the owner, for an authenticator app: ${DEMO_TOTP_SECRET}`);
  } catch (e) {
    if (!(e instanceof SeedRefused)) throw e;
    console.error(`seed:launch refused: ${e.message}`);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
