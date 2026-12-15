import { createHash } from 'node:crypto';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { audit } from '@/core/audit';
import type { OrgCtx } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { now as clockNow } from '@/core/clock';
import { env } from '@/core/env';
import { type Tx, withOrg } from '@/core/db/rls';
import { Refused } from '@/core/errors';
import { lockOrg } from '@/core/tenancy/orgs';
import type { Prisma } from '@/generated/prisma/client';
import {
  AssistConfig,
  Day,
  DecisionPolicy,
  FakeModel,
  ReadinessRules,
  type CodeItems,
  type DetailCode,
  type EventType,
  type LoadedTemplate,
  type Replay,
  type ResultCode,
  addDays,
  canonical,
  draftSummary,
  evaluateGates,
  loadTemplate,
  readiness,
  replay,
  schedule,
  simulateSlip,
  validateTemplate,
} from '@/lib/launch';
import assistDefault from '../../../../../config/launchkit/assist.json';
import policyDefault from '../../../../../config/launchkit/decision-policy.json';
import edgeDefault from '../../../../../config/launchkit/edge.json';
import rulesDefault from '../../../../../config/launchkit/readiness-rules.json';
import miniLaunch from '../../../../../config/launchkit/templates/mini-launch.v1.json';
import productLaunch from '../../../../../config/launchkit/templates/product-launch.v1.json';
import fakeAssist from '../../../../../fixtures/fake-model/assist.json';

// The launch store (PHASE-2-PLAN 2.4, 2.5): the one place rows become the Phase 1 engines' inputs and back. Every read
// and write runs inside withOrg. "Now" is the clock's instant turned into a day here, at the edge, with the org's
// fixed UTC offset (PHASE-2-PLAN decision 1, D-042), and passed into the engines. State, readiness, gates, the
// schedule and the meeting are replayed from the event log on every read; nothing they compute is stored (CLAUDE.md
// non-negotiable 3). Only this file inserts LaunchEvent, and nothing updates or deletes one (non-negotiable 4; a
// trigger refuses it too).

export const CONFIG_KINDS = ['readiness_rules', 'decision_policy', 'assist', 'edge'] as const;
export type ConfigKind = (typeof CONFIG_KINDS)[number];

/** The org's fixed UTC offset in minutes (D-042). Illustrative default 0 (UTC) until an org saves one. An optional
 *  `as_of` day pins the day every append and read uses instead of the clock's, **only while DEMO_MODE=1** (the e2e
 *  server and a local demo); otherwise it is refused on save and ignored on read, so a pinned day never reaches a
 *  real org (PHASE-3-PLAN decision 2, D-057, D-067). Every page then says "Viewing as of … (pinned in configuration)". */
export const EdgeConfig = z.object({
  illustrative: z.boolean().optional(),
  note: z.string().optional(),
  utc_offset_minutes: z.number().int().min(-720).max(840),
  as_of: Day.optional(),
});

const CONFIG_DEFAULTS: Record<ConfigKind, unknown> = {
  readiness_rules: rulesDefault,
  decision_policy: policyDefault,
  assist: assistDefault,
  edge: edgeDefault,
};
const CONFIG_SCHEMAS: Record<ConfigKind, z.ZodType> = {
  readiness_rules: ReadinessRules,
  decision_policy: DecisionPolicy,
  assist: AssistConfig,
  edge: EdgeConfig,
};
/** The illustrative templates under config/launchkit/templates, by key. Copied into an org as version 1 on first use. */
const BUILT_IN = new Map<string, unknown>([
  [miniLaunch.key, miniLaunch],
  [productLaunch.key, productLaunch],
]);

const sha256 = (doc: unknown) => createHash('sha256').update(canonical(doc), 'utf8').digest('hex');
const json = (v: unknown) => v as Prisma.InputJsonValue;

// ---- days at the edge

/** The day (`YYYY-MM-DD`) of an instant at a fixed offset from UTC, in minutes (D-042). */
export function dayAt(instant: Date, offsetMinutes: number): string {
  return new Date(instant.getTime() + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

// A @db.Date column round-trips as UTC midnight (the connection runs at timezone=UTC, src/core/db/index.ts).
const toDb = (day: string) => new Date(`${day}T00:00:00Z`);
const fromDb = (d: Date) => d.toISOString().slice(0, 10);

// ---- access

/** PRD 13: the scorekeeper role has no launch access. Every other member reads; the engine checks launch roles. */
function access(ctx: OrgCtx) {
  if (ctx.role === 'scorekeeper') throw new Refused('The scorekeeper role has no launch access.');
}

/** Creating a launch, uploading a template and saving configuration need org.update (owner, admin; PRD 13,
 *  PHASE-2-PLAN decision 2). The actions check it too; this keeps a direct store caller to the same rule (D-055). */
function manage(ctx: OrgCtx) {
  access(ctx);
  if (!can(ctx.role, 'org.update')) throw new Refused('Only an owner or admin may do that.');
}

/** A launch of this org by id, or notFound() before any other answer (INV-01 to 04). `lock` takes the row lock that
 *  serialises appends to one launch, so two events cannot get the same seq. */
async function launchRow(tx: Tx, ctx: OrgCtx, id: string, opts: { lock?: boolean } = {}) {
  if (opts.lock) await tx.$queryRaw`SELECT 1 FROM "Launch" WHERE "id" = ${id}::uuid AND "orgId" = ${ctx.orgId}::uuid FOR UPDATE`;
  const launch = await tx.launch.findFirst({ where: { orgId: ctx.orgId, id } });
  if (!launch) notFound();
  return launch;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** PRD 13: a person named in a launch role must be a member of the org with launch access. Anyone else, including a
 *  member of another org, is notFound(), the same answer as an id that does not exist (D-046). */
async function requireMembers(tx: Tx, orgId: string, ids: readonly string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return;
  if (!unique.every((id) => UUID.test(id))) notFound();
  const n = await tx.membership.count({ where: { orgId, userId: { in: unique }, role: { not: 'scorekeeper' } } });
  if (n !== unique.length) notFound();
}

/** The people an event's payload names, when it has the expected shape; the engine judges everything else. */
function peopleIn(type: string, payload: Record<string, unknown>): string[] {
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  if (type === 'create') return strings([payload.sponsor, payload.approver]);
  if (type === 'set_raci') return strings(payload.people);
  if (type === 'decide' && Array.isArray(payload.conditions)) {
    return strings(payload.conditions.map((c) => (c && typeof c === 'object' ? (c as Record<string, unknown>).owner : undefined)));
  }
  return [];
}

// ---- documents (templates and configuration), append-only and versioned

async function latestConfig(tx: Tx, orgId: string, kind: ConfigKind) {
  return tx.launchConfigVersion.findFirst({ where: { orgId, kind }, orderBy: { version: 'desc' } });
}

/** The org's current version of a configuration kind; the illustrative file is copied in as version 1 first if the
 *  org has none, so a launch always pins a stored version (D-043). */
async function currentConfig(tx: Tx, ctx: OrgCtx, kind: ConfigKind) {
  const latest = await latestConfig(tx, ctx.orgId, kind);
  if (latest) return latest;
  const document = CONFIG_DEFAULTS[kind];
  const row = await tx.launchConfigVersion.create({
    data: { orgId: ctx.orgId, kind, version: 1, document: json(document), sha256: sha256(document), createdById: ctx.userId },
  });
  await audit(ctx, 'launch.config.saved', { targetType: 'launchConfigVersion', targetId: row.id, data: { kind, version: 1, sha256: row.sha256, source: 'built-in' } }, tx);
  return row;
}

/** The org's latest version of a template key; a built-in template is copied in as version 1 first (D-043). */
async function currentTemplate(tx: Tx, ctx: OrgCtx, key: string) {
  const latest = await tx.launchTemplateVersion.findFirst({ where: { orgId: ctx.orgId, key }, orderBy: { version: 'desc' } });
  if (latest) return latest;
  const document = BUILT_IN.get(key);
  if (document === undefined) throw new Refused(`There is no template "${key}".`);
  const row = await tx.launchTemplateVersion.create({
    data: { orgId: ctx.orgId, key, version: 1, document: json(document), sha256: sha256(document), createdById: ctx.userId },
  });
  await audit(ctx, 'launch.template.uploaded', { targetType: 'launchTemplateVersion', targetId: row.id, data: { key, version: 1, sha256: row.sha256, source: 'built-in' } }, tx);
  return row;
}

/** A pinned day is honoured only in demo mode (D-067): the e2e server and a local demo set DEMO_MODE=1. */
const pinAllowed = () => env.DEMO_MODE === '1';

/** The day the engines see for an instant: the org's pinned `as_of` day if its latest `edge` document has one
 *  (D-057), else the instant at the org's fixed UTC offset (D-042). Read only. */
async function dayOf(tx: Tx, orgId: string, instant: Date): Promise<{ day: string; pinned: boolean }> {
  const row = await latestConfig(tx, orgId, 'edge');
  const edge = EdgeConfig.parse(row ? row.document : edgeDefault);
  return edge.as_of && pinAllowed() ? { day: edge.as_of, pinned: true } : { day: dayAt(instant, edge.utc_offset_minutes), pinned: false };
}

type LaunchRow = Awaited<ReturnType<typeof launchRow>>;

/** The template, rules and policy versions the launch pinned when it was created. */
async function pinned(tx: Tx, launch: LaunchRow): Promise<{ t: LoadedTemplate; config: { rules: unknown; policy: unknown } }> {
  const { orgId } = launch;
  const [tv, rules, policy] = await Promise.all([
    tx.launchTemplateVersion.findUnique({ where: { orgId_key_version: { orgId, key: launch.templateKey, version: launch.templateVersion } } }),
    tx.launchConfigVersion.findUnique({ where: { orgId_kind_version: { orgId, kind: 'readiness_rules', version: launch.rulesVersion } } }),
    tx.launchConfigVersion.findUnique({ where: { orgId_kind_version: { orgId, kind: 'decision_policy', version: launch.policyVersion } } }),
  ]);
  if (!tv || !rules || !policy) throw new Error(`launch ${launch.id}: a pinned document is missing`);
  return { t: loadTemplate(tv.document), config: { rules: rules.document, policy: policy.document } };
}

// ---- the event log

type EventRow = Awaited<ReturnType<typeof eventRows>>[number];

function eventRows(tx: Tx, orgId: string, launchId: string) {
  return tx.launchEvent.findMany({ where: { orgId, launchId }, orderBy: { seq: 'asc' } });
}

const toEngine = (r: EventRow) => ({ seq: r.seq, on: fromDb(r.on), actor: r.actorUserId, type: r.type, payload: r.payload });

export type Appended = { seq: number; on: string; code: ResultCode; details: CodeItems<DetailCode>[] };

/**
 * Appends one event (PHASE-2-PLAN 2.4). The launch row is locked so the next seq is assigned once; the whole log plus
 * the new event is replayed to get its code; the row is stored with that code, refused or not (PRD 4.3). An accepted
 * event also writes its AuditEvent in the same transaction (PRD 12).
 */
export async function appendEvent(ctx: OrgCtx, launchId: string, type: EventType, payload: Record<string, unknown>, opts: { now?: Date } = {}): Promise<Appended> {
  access(ctx);
  return withOrg(ctx, async (tx) => {
    const launch = await launchRow(tx, ctx, launchId, { lock: true });
    await requireMembers(tx, ctx.orgId, peopleIn(type, payload));
    const instant = opts.now ?? clockNow();
    const { day: on } = await dayOf(tx, ctx.orgId, instant);
    const rows = await eventRows(tx, ctx.orgId, launch.id);
    const seq = (rows.at(-1)?.seq ?? 0) + 1;
    const { t, config } = await pinned(tx, launch);
    const r = replay(t, config, [...rows.map(toEngine), { seq, on, actor: ctx.userId, type, payload }]);
    const row = r.log.find((l) => l.seq === seq)!;
    await tx.launchEvent.create({
      data: { orgId: ctx.orgId, launchId: launch.id, seq, on: toDb(on), at: instant, actorUserId: ctx.userId, type, payload: json(payload), code: row.code, details: json(row.details) },
    });
    if (row.code === 'OK') await audit(ctx, `launch.${type}`, { targetType: 'launch', targetId: launch.id, data: { seq, on } }, tx);
    return { seq, on, code: row.code, details: row.details };
  });
}

export type CreateInput = { templateKey: string; name: string; kind: string; launchDate: string; sponsor: string; approver: string };
export type Created = { launchId: string | null; code: ResultCode; details: CodeItems<DetailCode>[] };

/**
 * `create` (PRD 4.2): the event is run through the lifecycle first. Accepted, it writes the launch (pinning the
 * template, rules and policy versions), its seq-1 event, its three launch people and an audit row. Refused, there is
 * no launch to hold the event, so only an audit row records the attempt (D-047).
 */
export async function createLaunch(ctx: OrgCtx, i: CreateInput, opts: { now?: Date } = {}): Promise<Created> {
  manage(ctx);
  return withOrg(ctx, async (tx) => {
    await requireMembers(tx, ctx.orgId, [i.sponsor, i.approver]);
    await lockOrg(tx, ctx.orgId); // serialises next-version numbers for the built-in copies (D-055)
    const instant = opts.now ?? clockNow();
    const { day: on } = await dayOf(tx, ctx.orgId, instant);
    const tv = await currentTemplate(tx, ctx, i.templateKey);
    const [rules, policy] = [await currentConfig(tx, ctx, 'readiness_rules'), await currentConfig(tx, ctx, 'decision_policy')];
    const payload = { name: i.name, kind: i.kind, launch_date: i.launchDate, sponsor: i.sponsor, approver: i.approver };
    const r = replay(loadTemplate(tv.document), { rules: rules.document, policy: policy.document }, [{ seq: 1, on, actor: ctx.userId, type: 'create', payload }]);
    const row = r.log[0]!;
    if (row.code !== 'OK') {
      await audit(ctx, 'launch.create_refused', { data: { on, code: row.code, details: json(row.details) } }, tx);
      return { launchId: null, code: row.code, details: row.details };
    }
    const launch = await tx.launch.create({
      data: {
        orgId: ctx.orgId, name: r.name!, kind: r.kind!, templateKey: tv.key, templateVersion: tv.version,
        rulesVersion: rules.version, policyVersion: policy.version, planStart: toDb(on),
      },
    });
    await tx.launchEvent.create({
      data: { orgId: ctx.orgId, launchId: launch.id, seq: 1, on: toDb(on), at: instant, actorUserId: ctx.userId, type: 'create', payload: json(payload), code: 'OK', details: [] },
    });
    await tx.launchPerson.createMany({
      data: [['lead', r.lead!], ['sponsor', r.sponsor!], ['approver', r.approver!]].map(([role, userId]) => ({ orgId: ctx.orgId, launchId: launch.id, userId: userId!, role: role! })),
    });
    const data = { on, templateKey: tv.key, templateVersion: tv.version, rulesVersion: rules.version, policyVersion: policy.version };
    await audit(ctx, 'launch.create', { targetType: 'launch', targetId: launch.id, data: { seq: 1, ...data } }, tx);
    return { launchId: launch.id, code: 'OK', details: [] };
  });
}

// ---- uploads (PHASE-2-PLAN decision 3: a whole validated JSON document becomes the next version)

/** A template document, validated by the Phase 1 engine (PRD 5.2); its `version` must be the key's next (D-048). */
export async function uploadTemplate(ctx: OrgCtx, raw: unknown) {
  manage(ctx);
  let v: ReturnType<typeof validateTemplate>;
  try {
    v = validateTemplate(raw);
  } catch {
    throw new Refused('That is not a template document (PRD 5.1).');
  }
  if (v.codes.length) throw new Refused(`Template refused: ${v.codes.map((c) => `${c.code} [${c.items.join(', ')}]`).join('; ')}.`);
  return withOrg(ctx, async (tx) => {
    await lockOrg(tx, ctx.orgId);
    const { key, version } = v.template;
    const latest = await tx.launchTemplateVersion.findFirst({ where: { orgId: ctx.orgId, key }, orderBy: { version: 'desc' } });
    const next = (latest?.version ?? 0) + 1;
    if (version !== next) throw new Refused(`Template "${key}" must be uploaded as version ${next}.`);
    const row = await tx.launchTemplateVersion.create({ data: { orgId: ctx.orgId, key, version, document: json(raw), sha256: sha256(raw), createdById: ctx.userId } });
    await audit(ctx, 'launch.template.uploaded', { targetType: 'launchTemplateVersion', targetId: row.id, data: { key, version, sha256: row.sha256, source: 'upload' } }, tx);
    return { key, version, sha256: row.sha256 };
  });
}

/** A configuration document, validated by its Phase 1 schema, stored as the kind's next version. */
export async function saveConfig(ctx: OrgCtx, kind: ConfigKind, raw: unknown) {
  manage(ctx);
  if (!CONFIG_SCHEMAS[kind].safeParse(raw).success) throw new Refused(`That is not a valid ${kind} document.`);
  if (kind === 'edge' && (raw as { as_of?: unknown }).as_of !== undefined && !pinAllowed()) {
    throw new Refused('A pinned as_of day is only for demo mode (DEMO_MODE=1); it would let events be recorded on any day.');
  }
  return withOrg(ctx, async (tx) => {
    await lockOrg(tx, ctx.orgId);
    const version = ((await latestConfig(tx, ctx.orgId, kind))?.version ?? 0) + 1;
    const row = await tx.launchConfigVersion.create({ data: { orgId: ctx.orgId, kind, version, document: json(raw), sha256: sha256(raw), createdById: ctx.userId } });
    await audit(ctx, 'launch.config.saved', { targetType: 'launchConfigVersion', targetId: row.id, data: { kind, version, sha256: row.sha256, source: 'upload' } }, tx);
    return { kind, version, sha256: row.sha256 };
  });
}

// ---- reads (PHASE-2-PLAN 2.5): everything by replaying through the Phase 1 engines

/** The engines' snapshot (PRD 6.1) of a replayed launch. */
export function snapshotOf(r: Replay, planStart: string) {
  const tasks = Object.fromEntries(
    Object.entries(r.tasks).map(([k, s]) => [
      k,
      { status: s.status, ...(s.done_on ? { done_on: s.done_on } : {}), ...(s.remaining_days !== undefined ? { remaining_days: s.remaining_days } : {}) },
    ]),
  );
  return { launch_date: r.launch_date, plan_start: planStart, raci: r.raci, tasks };
}

export type TrailRow = { seq: number; on: string; at: string; actorUserId: string; type: string; payload: unknown; code: string; details: unknown };

async function loaded(tx: Tx, ctx: OrgCtx, launchId: string, instant: Date) {
  const launch = await launchRow(tx, ctx, launchId);
  const rows = await eventRows(tx, ctx.orgId, launch.id);
  const { t, config } = await pinned(tx, launch);
  const r = replay(t, config, rows.map(toEngine));
  // "Today" is the clock's day, but never before the latest accepted event's day: a done_on after today is refused
  // by the engines, and an offset change or clock skew must not make a stored launch unreadable (D-049).
  const lastOk = rows.filter((x) => x.code === 'OK').map((x) => fromDb(x.on)).sort().at(-1);
  const clock = await dayOf(tx, ctx.orgId, instant);
  const today = lastOk && lastOk > clock.day ? lastOk : clock.day;
  const planStart = fromDb(launch.planStart);
  return { launch, rows, t, config, r, today, pinned: clock.pinned, snap: snapshotOf(r, planStart), planStart };
}

/** The board, gates, schedule, meeting and trail of one launch (PHASE-2-PLAN 2.5), plus what the pages need to show
 *  them in words (PHASE-3-PLAN): display names, the pinned rules' severities, the viewer's launch roles and the events
 *  the engine would not refuse from the viewer for their role or the state, and, for one workstream, the assist draft. */
export async function launchView(ctx: OrgCtx, launchId: string, opts: { now?: Date; assistFor?: string } = {}) {
  access(ctx);
  return withOrg(ctx, async (tx) => {
    const { launch, rows, t, config, r, today, pinned: dayPinned, snap, planStart } = await loaded(tx, ctx, launchId, opts.now ?? clockNow());
    const people = await peopleOf(tx, ctx.orgId);
    const trail: TrailRow[] = rows.map((x) => ({
      seq: x.seq, on: fromDb(x.on), at: x.at.toISOString(), actorUserId: x.actorUserId, type: x.type, payload: x.payload, code: x.code, details: x.details,
    }));
    return {
      launch: {
        id: launch.id, name: launch.name, kind: launch.kind, templateKey: launch.templateKey, templateVersion: launch.templateVersion,
        rulesVersion: launch.rulesVersion, policyVersion: launch.policyVersion, planStart,
      },
      today,
      pinned: dayPinned,
      template: t,
      people: people.labels,
      members: people.members,
      severity: ReadinessRules.parse(config.rules).severity,
      viewer: viewerOf(t, config, rows.map(toEngine), r, ctx.userId, today),
      assist: opts.assistFor === undefined ? null : await assistFor(tx, ctx.orgId, t, r, opts.assistFor),
      replay: r,
      /** true when every stored code equals the code the replay gives now; false would mean a pinned document changed */
      consistent: r.log.length === rows.length && r.log.every((l, i) => l.seq === rows[i]!.seq && l.code === rows[i]!.code),
      board: readiness(t, config.rules, snap, today),
      gates: evaluateGates(t, snap, today),
      schedule: schedule(t, snap, { mode: 'as_of', today }),
      plan: schedule(t, snap, { mode: 'plan' }),
      meeting: { open: r.state === 'decision', votes: r.votes, decision: r.decision },
      trail,
    };
  });
}

/** The slip simulator (PRD 9.2) on the launch as of today. Writes nothing. */
export async function launchSlip(ctx: OrgCtx, launchId: string, change: unknown, opts: { now?: Date } = {}) {
  access(ctx);
  return withOrg(ctx, async (tx) => {
    const { t, today, snap } = await loaded(tx, ctx, launchId, opts.now ?? clockNow());
    try {
      return simulateSlip(t, snap, { mode: 'as_of', today }, change);
    } catch (e) {
      // Every throw of simulateSlip is about its input (D-059): a malformed change, an unknown task, or a done task.
      if (e instanceof z.ZodError) throw new Refused('That is not a slip change (PRD 9.2).');
      if (e instanceof Error && e.message.startsWith('slip names an unknown task')) throw new Refused('That task is not in this launch’s template.');
      if (e instanceof Error && e.message.startsWith('slip names a done task')) throw new Refused('That task is done; the slip simulator changes only tasks that are not done (PRD 9.2).');
      throw e;
    }
  });
}

/** The org's launches, newest first, with each one's replayed state. */
export async function launchList(ctx: OrgCtx) {
  access(ctx);
  return withOrg(ctx, async (tx) => {
    const launches = await tx.launch.findMany({ where: { orgId: ctx.orgId }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] });
    const out = [];
    for (const l of launches) {
      const rows = await eventRows(tx, ctx.orgId, l.id);
      const { t, config } = await pinned(tx, l);
      const r = replay(t, config, rows.map(toEngine));
      out.push({ id: l.id, name: l.name, kind: l.kind, state: r.state, launch_date: r.launch_date });
    }
    return out;
  });
}

// ---- Phase 3 reads (PHASE-3-PLAN 3.1 to 3.7)

export type Member = { id: string; label: string; role: string };

/** The org's members by user id, for display ("Imani Castellan", or the email when no name is set), and the members a
 *  launch role may name (everyone but the scorekeeper role, D-046). */
async function peopleOf(tx: Tx, orgId: string) {
  const rows = await tx.membership.findMany({ where: { orgId }, include: { user: { select: { id: true, email: true, name: true } } }, orderBy: { createdAt: 'asc' } });
  const members: Member[] = rows.map((m) => ({ id: m.userId, label: m.user.name ?? m.user.email, role: m.role }));
  return { labels: Object.fromEntries(members.map((m) => [m.id, m.label])) as Record<string, string>, members: members.filter((m) => m.role !== 'scorekeeper') };
}

/** Codes that mean the engine would refuse the viewer whatever the payload's content: the state or the role. A probe
 *  that gets OK or PRECONDITION_FAILED shows its form; the real event is still judged on submit (D-058). */
const REFUSED_ANYWAY: ReadonlySet<ResultCode> = new Set(['INVALID_PAYLOAD', 'OUT_OF_ORDER', 'INVALID_TRANSITION', 'NOT_PERMITTED']);

type EngineEvent = ReturnType<typeof toEngine>;

/**
 * The viewer's launch roles in words, and the events the lifecycle engine would not refuse from them now for their
 * role or the state. Found by replaying the log plus one probe event per candidate, as the viewer, on `today`; nothing
 * is written and no rule is restated here (PHASE-3-PLAN 3.2: "the engine still decides", D-058).
 */
export function viewerOf(t: LoadedTemplate, config: { rules: unknown; policy: unknown }, events: readonly EngineEvent[], r: Replay, userId: string, today: string) {
  const seq = (events.at(-1)?.seq ?? 0) + 1;
  const may = (type: EventType, payload: Record<string, unknown>) => {
    const code = replay(t, config, [...events, { seq, on: today, actor: userId, type, payload }]).log.find((l) => l.seq === seq)!.code;
    return !REFUSED_ANYWAY.has(code);
  };
  const firstTask = (w: string) => t.order.find((k) => t.byKey.get(k)!.workstream === w);
  const probes: [EventType, Record<string, unknown>][] = [
    ['submit_plan', {}],
    ['set_raci', { workstream: t.wsOrder[0], role: 'R', people: [] }],
    ['open_readiness', {}],
    ['move_launch_date', { new_date: addDays(today, 1) }],
    ['open_decision', {}],
    ['decide', { outcome: 'hold', reason: 'probe' }],
    ['mark_launched', {}],
    ['close', {}],
    ['hold', { reason: 'probe' }],
    ['resume', {}],
    ['cancel', { reason: 'probe' }],
  ];
  const roles: string[] = [];
  if (r.lead === userId) roles.push('lead');
  if (r.sponsor === userId) roles.push('sponsor');
  if (r.approver === userId) roles.push('approver');
  for (const w of t.wsOrder) for (const k of ['A', 'R'] as const) if (r.raci[w]?.[k].includes(userId)) roles.push(`${k} of ${w}`);
  return {
    userId,
    roles,
    /** launch-wide events, in the order of PRD 4.2 */
    events: probes.filter(([type, payload]) => may(type, payload)).map(([type]) => type),
    /** workstreams whose tasks the viewer may update */
    update: t.wsOrder.filter((w) => firstTask(w) !== undefined && may('update_task', { task: firstTask(w), note: 'probe' })),
    /** workstreams the viewer may vote for */
    vote: t.wsOrder.filter((w) => may('vote', { workstream: w, vote: 'go' })),
    /** open conditions the viewer may mark met */
    meet: (r.decision?.conditions ?? []).filter((c) => c.met_on === null && may('meet_condition', { condition: c.id })).map((c) => c.id),
  };
}

/** The assist draft for one workstream (PRD 14), only when the org has saved an `assist` document and AI_ENABLED is
 *  not 0 (PHASE-3-PLAN decision 4 (a)). The model is FakeModel over a stored fixture; on any check failure the
 *  template summary is used. The draft sets nothing. */
async function assistFor(tx: Tx, orgId: string, t: LoadedTemplate, r: Replay, ws: string) {
  const row = await latestConfig(tx, orgId, 'assist');
  if (env.AI_ENABLED === '0' || !row) return { enabled: false as const };
  const w = t.workstreams.find((x) => x.key === ws);
  if (!w) return { enabled: false as const };
  const keys = t.order.filter((k) => t.byKey.get(k)!.workstream === ws);
  const input = {
    name: w.name,
    done: keys.filter((k) => r.tasks[k]!.status === 'done').length,
    total: keys.length,
    blocked: keys.filter((k) => r.tasks[k]!.status === 'blocked').length,
    notes: keys.flatMap((k) => r.tasks[k]!.notes),
  };
  const model = new FakeModel(fakeAssist.responses as [string, string][]);
  return { enabled: true as const, draft: draftSummary(input, model, row.document) };
}

/** The create form's choices (PHASE-3-PLAN 3.1): template keys (the org's stored ones and the built-in ones), and the
 *  members a launch role may name. */
export async function createOptions(ctx: OrgCtx) {
  manage(ctx);
  return withOrg(ctx, async (tx) => {
    const stored = await tx.launchTemplateVersion.findMany({ where: { orgId: ctx.orgId }, select: { key: true }, distinct: ['key'] });
    const templates = [...new Set([...BUILT_IN.keys(), ...stored.map((s) => s.key)])].sort();
    return { templates, members: (await peopleOf(tx, ctx.orgId)).members };
  });
}

/** Templates and configuration (PHASE-3-PLAN 3.7): every stored version with its hash, newest first, the latest
 *  document of each key and kind, and the built-in documents in use where the org has stored none. */
export async function launchDocuments(ctx: OrgCtx) {
  access(ctx);
  return withOrg(ctx, async (tx) => {
    const [templates, configs] = await Promise.all([
      tx.launchTemplateVersion.findMany({ where: { orgId: ctx.orgId }, orderBy: [{ key: 'asc' }, { version: 'desc' }] }),
      tx.launchConfigVersion.findMany({ where: { orgId: ctx.orgId }, orderBy: [{ kind: 'asc' }, { version: 'desc' }] }),
    ]);
    const row = (x: { version: number; sha256: string; createdAt: Date }) => ({ version: x.version, sha256: x.sha256, createdAt: x.createdAt.toISOString() });
    return {
      templates: [...new Set([...BUILT_IN.keys(), ...templates.map((x) => x.key)])].sort().map((key) => {
        const versions = templates.filter((x) => x.key === key);
        return { key, versions: versions.map(row), current: versions[0]?.document ?? BUILT_IN.get(key)!, builtIn: versions.length === 0 };
      }),
      configs: CONFIG_KINDS.map((kind) => {
        const versions = configs.filter((x) => x.kind === kind);
        return { kind, versions: versions.map(row), current: versions[0]?.document ?? CONFIG_DEFAULTS[kind], builtIn: versions.length === 0 };
      }),
    };
  });
}
