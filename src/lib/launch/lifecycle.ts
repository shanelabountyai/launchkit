// The launch lifecycle (PRD section 4): one replay function over the append-only event log. Every event gets exactly
// one result code, the first that applies: INVALID_PAYLOAD, OUT_OF_ORDER, INVALID_TRANSITION, NOT_PERMITTED,
// PRECONDITION_FAILED, OK. A refused event changes nothing and is still in the log.
import { z } from 'zod';
import { Day, toDayNumber } from './day';
import { checkDecision, Decision, type DetailCode, type Vote } from './decision';
import { cmp } from './num';
import { readinessFor, type Status } from './readiness';
import { derive, type RaciEntry, TaskStatus, type TaskState } from './snapshot';
import type { CodeItems, LoadedTemplate } from './template';

export const RESULT_CODES = ['INVALID_PAYLOAD', 'OUT_OF_ORDER', 'INVALID_TRANSITION', 'NOT_PERMITTED', 'PRECONDITION_FAILED', 'OK'] as const;
export type ResultCode = (typeof RESULT_CODES)[number];
export type LaunchState = 'none' | 'draft' | 'planning' | 'readiness' | 'decision' | 'go' | 'launched' | 'on_hold' | 'closed' | 'cancelled';

const text = z.string().trim().min(1);
const Empty = z.object({}).strict();
export const PAYLOADS = {
  create: z.object({ name: text, kind: z.enum(['product', 'campaign', 'rebrand']), launch_date: Day, sponsor: text, approver: text }).strict(),
  submit_plan: Empty,
  set_raci: z.object({ workstream: z.string(), role: z.enum(['R', 'A', 'C', 'I']), people: z.array(text) }).strict()
    .refine((p) => p.role !== 'A' || p.people.length <= 1, 'A holds at most one person'),
  open_readiness: Empty,
  update_task: z.object({ task: z.string(), status: TaskStatus.optional(), remaining_days: z.number().int().min(0).optional(), note: z.string().trim().min(1).max(500).optional() }).strict()
    .refine((p) => p.status !== undefined || p.remaining_days !== undefined || p.note !== undefined, 'needs status, remaining_days or note'),
  move_launch_date: z.object({ new_date: Day }).strict(),
  open_decision: Empty,
  vote: z.object({ workstream: z.string(), vote: z.enum(['go', 'go_with_conditions', 'no_go']), reason: z.string().optional() }).strict()
    .refine((p) => p.vote === 'go' || (p.reason ?? '').trim().length > 0, 'a vote other than go needs a reason'),
  decide: Decision.strict()
    .refine((p) => p.new_launch_date === undefined || p.outcome === 'no_go', 'new_launch_date only with no_go')
    .refine((p) => p.conditions === undefined || p.outcome === 'conditional_go', 'conditions only with conditional_go'),
  meet_condition: z.object({ condition: text }).strict(),
  mark_launched: Empty,
  close: Empty,
  hold: z.object({ reason: text }).strict(),
  resume: Empty,
  cancel: z.object({ reason: text }).strict(),
} as const;
export type EventType = keyof typeof PAYLOADS;

const ALLOWED: Record<EventType, readonly LaunchState[]> = {
  create: ['none'],
  submit_plan: ['draft'],
  set_raci: ['draft', 'planning', 'readiness'],
  open_readiness: ['planning'],
  update_task: ['planning', 'readiness', 'decision', 'go'],
  move_launch_date: ['planning', 'readiness', 'on_hold', 'go'],
  open_decision: ['readiness'],
  vote: ['decision'],
  decide: ['decision'],
  meet_condition: ['go', 'launched'],
  mark_launched: ['go'],
  close: ['launched'],
  hold: ['planning', 'readiness', 'decision', 'go'],
  resume: ['on_hold'],
  cancel: ['draft', 'planning', 'readiness', 'decision', 'go', 'on_hold'],
};

export const LaunchEvent = z.object({
  seq: z.number().int().min(1),
  on: Day,
  actor: text,
  type: z.string(),
  payload: z.record(z.string(), z.unknown()).default({}),
});
export type LaunchEvent = z.infer<typeof LaunchEvent>;

export type ConditionState = { id: string; text: string; owner: string; due: string; met_on: string | null };
export type DecisionRecord = {
  outcome: Decision['outcome'];
  on: string;
  readiness: Status;
  reason: string | null;
  override_reason: string | null;
  votes: Record<string, Vote>;
  conditions: ConditionState[];
  voided: boolean;
};
export type LogRow = { seq: number; on: string; actor: string; type: string; code: ResultCode; details: CodeItems<DetailCode>[] };
export type Replay = {
  state: LaunchState;
  name: string | null;
  kind: string | null;
  launch_date: string | null;
  lead: string | null;
  sponsor: string | null;
  approver: string | null;
  resume_to: LaunchState | null;
  raci: Record<string, RaciEntry>;
  tasks: Record<string, TaskState & { notes: string[] }>;
  votes: Record<string, Vote> | null;
  decision: DecisionRecord | null;
  log: LogRow[];
};

function initial(t: LoadedTemplate): Replay {
  return {
    state: 'none', name: null, kind: null, launch_date: null, lead: null, sponsor: null, approver: null, resume_to: null,
    raci: Object.fromEntries(t.wsOrder.map((w) => [w, { R: [], A: [], C: [], I: [] }])),
    tasks: Object.fromEntries(t.order.map((k) => [k, { status: 'not_started' as const, notes: [] }])),
    votes: null, decision: null, log: [],
  };
}

function readinessNow(t: LoadedTemplate, rules: unknown, r: Replay, on: number): Status {
  const tasks = Object.fromEntries(
    Object.entries(r.tasks).map(([k, s]) => [
      k,
      { status: s.status, ...(s.done_on ? { done_on: s.done_on } : {}), ...(s.remaining_days !== undefined ? { remaining_days: s.remaining_days } : {}) },
    ]),
  );
  const { d } = derive(t, { launch_date: r.launch_date, raci: r.raci, tasks }, on);
  return readinessFor(t, rules, d, on).overall;
}

/** Replay events (in seq order, whatever order they arrive in) through the one lifecycle function. */
export function replay(t: LoadedTemplate, config: { rules: unknown; policy: unknown }, eventsRaw: readonly unknown[]): Replay {
  const parsed = eventsRaw.map((e, i) => ({ i, e: LaunchEvent.safeParse(e), raw: e as Record<string, unknown> }));
  const seqOf = (x: (typeof parsed)[number]) => {
    const n = x.e.success ? x.e.data.seq : Number(x.raw?.seq);
    return Number.isSafeInteger(n) ? n : 0;
  };
  parsed.sort((a, b) => seqOf(a) - seqOf(b) || a.i - b.i);

  const r = initial(t);
  // A seq carried by more than one event refuses every copy, so arrival order cannot pick a winner (D-035).
  const seqCount = new Map<number, number>();
  for (const p of parsed) seqCount.set(seqOf(p), (seqCount.get(seqOf(p)) ?? 0) + 1);
  let lastOk: number | null = null;

  for (const p of parsed) {
    const env = p.e.success ? p.e.data : null;
    const row: LogRow = {
      seq: seqOf(p), on: String(p.raw?.on ?? ''), actor: String(p.raw?.actor ?? ''), type: String(p.raw?.type ?? ''),
      code: 'OK', details: [],
    };
    r.log.push(row);
    const refuse = (code: ResultCode, details: CodeItems<DetailCode>[] = []) => {
      row.code = code;
      row.details = details;
    };

    // 1. payload
    if (!env || seqCount.get(row.seq)! > 1 || !(env.type in PAYLOADS)) { refuse('INVALID_PAYLOAD'); continue; }
    const type = env.type as EventType;
    const pay = PAYLOADS[type].safeParse(env.payload);
    if (!pay.success || !references(t, r, type, pay.data)) { refuse('INVALID_PAYLOAD'); continue; }
    const on = toDayNumber(env.on);
    // 2. order
    if (lastOk !== null && on < lastOk) { refuse('OUT_OF_ORDER'); continue; }
    // 3. state
    if (!ALLOWED[type].includes(r.state)) { refuse('INVALID_TRANSITION'); continue; }
    // 4. role
    if (!permitted(t, r, type, env.actor, pay.data)) { refuse('NOT_PERMITTED'); continue; }
    // 5. preconditions, then 6. apply
    const details = apply(t, config, r, type, env, on, pay.data);
    if (details.length) { refuse('PRECONDITION_FAILED', details); continue; }
    lastOk = on;
  }
  return r;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Payload = any;

function references(t: LoadedTemplate, r: Replay, type: EventType, p: Payload): boolean {
  if (type === 'set_raci' || type === 'vote') return t.wsOrder.includes(p.workstream);
  if (type === 'update_task') return t.byKey.has(p.task);
  if (type === 'meet_condition') return (r.decision?.conditions ?? []).some((c) => c.id === p.condition);
  return true;
}

function owns(r: Replay, ws: string, actor: string): boolean {
  const e = r.raci[ws];
  return !!e && (e.A.includes(actor) || e.R.includes(actor));
}

function permitted(t: LoadedTemplate, r: Replay, type: EventType, actor: string, p: Payload): boolean {
  const lead = actor === r.lead;
  switch (type) {
    case 'create': return true;
    case 'update_task': return lead || owns(r, t.byKey.get(p.task)!.workstream, actor);
    case 'vote': return r.raci[p.workstream]?.A[0] === actor;
    case 'decide': return actor === r.approver;
    case 'meet_condition': return lead || r.decision!.conditions.some((c) => c.id === p.condition && c.owner === actor);
    case 'hold':
    case 'resume': return lead || actor === r.sponsor;
    case 'cancel': return actor === r.sponsor;
    default: return lead;
  }
}

function voidDecision(r: Replay) {
  if (r.decision) r.decision.voided = true;
}

/** Returns detail codes when a precondition fails (nothing changed); otherwise applies the event and returns []. */
function apply(
  t: LoadedTemplate, config: { rules: unknown; policy: unknown }, r: Replay, type: EventType,
  env: LaunchEvent, on: number, p: Payload,
): CodeItems<DetailCode>[] {
  const fail = (code: DetailCode, items: string[] = []) => [{ code, items }];
  switch (type) {
    case 'create':
      if (toDayNumber(p.launch_date) <= on) return fail('NEW_DATE_INVALID');
      Object.assign(r, { state: 'draft', name: p.name, kind: p.kind, launch_date: p.launch_date, lead: env.actor, sponsor: p.sponsor, approver: p.approver });
      return [];
    case 'submit_plan':
      r.state = 'planning';
      return [];
    case 'set_raci':
      r.raci[p.workstream] = { ...r.raci[p.workstream]!, [p.role]: [...p.people] };
      return [];
    case 'open_readiness': {
      const missing = t.wsOrder.filter((w) => r.raci[w]!.A.length === 0);
      if (missing.length) return fail('MISSING_ACCOUNTABLE', missing);
      r.state = 'readiness';
      return [];
    }
    case 'update_task': {
      const s = r.tasks[p.task]!;
      if (p.status !== undefined) {
        s.status = p.status;
        if (p.status === 'done') { s.done_on = env.on; delete s.remaining_days; }
        else delete s.done_on;
      }
      if (p.remaining_days !== undefined && s.status !== 'done') s.remaining_days = p.remaining_days;
      if (p.note !== undefined) s.notes.push(p.note);
      return [];
    }
    case 'move_launch_date':
      if (toDayNumber(p.new_date) <= on) return fail('NEW_DATE_INVALID');
      r.launch_date = p.new_date;
      if (r.state === 'go') { r.state = 'readiness'; voidDecision(r); }
      return [];
    case 'open_decision':
      r.state = 'decision';
      r.votes = {};
      return [];
    case 'vote':
      r.votes![p.workstream] = { vote: p.vote, ...(p.reason !== undefined ? { reason: p.reason } : {}) };
      return [];
    case 'decide': {
      const readiness = readinessNow(t, config.rules, r, on);
      const codes = checkDecision({
        workstreams: t.wsOrder, votes: r.votes ?? {}, readiness, decision: p, launch_date: r.launch_date!, on: env.on, policy: config.policy,
      });
      if (codes.length) return codes;
      r.decision = {
        outcome: p.outcome, on: env.on, readiness, reason: p.reason ?? null, override_reason: p.override_reason ?? null,
        votes: { ...r.votes }, voided: false,
        conditions: [...(p.conditions ?? [])].sort((a, b) => cmp(a.id, b.id)).map((c) => ({ ...c, met_on: null })),
      };
      r.votes = null;
      if (p.outcome === 'go' || p.outcome === 'conditional_go') r.state = 'go';
      else if (p.outcome === 'no_go') {
        r.state = 'readiness';
        if (p.new_launch_date) r.launch_date = p.new_launch_date;
      } else { r.state = 'on_hold'; r.resume_to = 'readiness'; }
      return [];
    }
    case 'meet_condition': {
      const c = r.decision!.conditions.find((x) => x.id === p.condition)!;
      if (c.met_on === null) c.met_on = env.on;
      return [];
    }
    case 'mark_launched':
      if (on < toDayNumber(r.launch_date!)) return fail('BEFORE_LAUNCH_DATE');
      r.state = 'launched';
      return [];
    case 'close': {
      const open = (r.decision?.conditions ?? []).filter((c) => c.met_on === null).map((c) => c.id);
      if (open.length) return fail('CONDITIONS_OPEN', open);
      r.state = 'closed';
      return [];
    }
    case 'hold':
      r.resume_to = r.state === 'planning' ? 'planning' : 'readiness';
      if (r.state === 'go') voidDecision(r);
      r.state = 'on_hold';
      r.votes = null;
      return [];
    case 'resume':
      r.state = r.resume_to ?? 'readiness';
      r.resume_to = null;
      return [];
    case 'cancel':
      r.state = 'cancelled';
      r.votes = null;
      return [];
  }
}
