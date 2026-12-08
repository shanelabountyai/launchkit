// Schedule, critical path and slip simulator (PRD section 9). Whole calendar days; finish-to-start; no resources.
import { z } from 'zod';
import { Day, fromDayNumber, toDayNumber } from './day';
import { derive } from './snapshot';
import type { LoadedTemplate } from './template';

export type Mode = { mode: 'plan' } | { mode: 'as_of'; today: string };
export type ScheduledTask = {
  key: string;
  done: boolean;
  start: string | null;
  ready_on: string;
  due: string;
  float_days: number | null;
  on_critical_path: boolean;
};
export type Schedule = {
  launch_date: string;
  earliest_launch: string;
  slack_days: number;
  launch_must_move_days: number;
  critical_path: string[];
  late: { task: string; late_days: number }[];
  tasks: ScheduledTask[];
};

type Overrides = { days?: ReadonlyMap<string, number>; notBefore?: ReadonlyMap<string, number> };

function run(t: LoadedTemplate, snapshot: unknown, mode: Mode, o: Overrides = {}): Schedule {
  const today = mode.mode === 'as_of' ? toDayNumber(mode.today) : undefined;
  const { snap, d } = derive(t, snapshot, today);
  let anchor: number;
  if (mode.mode === 'plan') {
    if (!snap.plan_start) throw new Error('plan mode needs the snapshot plan_start');
    anchor = toDayNumber(snap.plan_start);
  } else anchor = today!;
  const asOf = mode.mode === 'as_of';
  const isDone = (k: string) => asOf && d.done(k);

  const start = new Map<string, number>();
  const ready = new Map<string, number>();
  const days = new Map<string, number>();
  for (const k of t.order) {
    const x = t.byKey.get(k)!;
    if (isDone(k)) {
      ready.set(k, d.doneDay(k)! + 1);
      continue;
    }
    const n = o.days?.get(k) ?? (asOf ? (d.state(k).remaining_days ?? x.duration_days) : x.duration_days);
    let s = Math.max(anchor, o.notBefore?.get(k) ?? anchor);
    for (const dep of x.depends_on) s = Math.max(s, ready.get(dep)!);
    start.set(k, s);
    days.set(k, n);
    ready.set(k, s + n);
  }

  const open = t.order.filter((k) => !isDone(k));
  const latestStart = new Map<string, number>();
  const float = new Map<string, number>();
  for (const k of [...open].reverse()) {
    let lr = d.L;
    for (const s of open) if (t.byKey.get(s)!.depends_on.includes(k)) lr = Math.min(lr, latestStart.get(s)!);
    latestStart.set(k, lr - days.get(k)!);
    float.set(k, latestStart.get(k)! - start.get(k)!);
  }

  const earliest = open.reduce((m, k) => Math.max(m, ready.get(k)!), open.length ? Number.MIN_SAFE_INTEGER : anchor);
  const least = open.reduce((m, k) => Math.min(m, float.get(k)!), Number.MAX_SAFE_INTEGER);
  const critical = new Set(open.filter((k) => float.get(k) === least));
  const slack = d.L - earliest;
  return {
    launch_date: snap.launch_date,
    earliest_launch: fromDayNumber(earliest),
    slack_days: slack,
    launch_must_move_days: Math.max(0, -slack),
    critical_path: t.order.filter((k) => critical.has(k)),
    late: open
      .filter((k) => ready.get(k)! > d.due(k) + 1)
      .map((k) => ({ task: k, late_days: ready.get(k)! - (d.due(k) + 1) })),
    tasks: t.order.map((k) => ({
      key: k,
      done: isDone(k),
      start: start.has(k) ? fromDayNumber(start.get(k)!) : null,
      ready_on: fromDayNumber(ready.get(k)!),
      due: fromDayNumber(d.due(k)),
      float_days: float.get(k) ?? null,
      on_critical_path: critical.has(k),
    })),
  };
}

export function schedule(t: LoadedTemplate, snapshot: unknown, mode: Mode): Schedule {
  return run(t, snapshot, mode);
}

export const SlipChange = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('duration'), task: z.string(), days: z.number().int().min(0) }),
  z.object({ kind: z.literal('start_no_earlier'), task: z.string(), date: Day }),
  z.object({ kind: z.literal('launch_date'), date: Day }),
]);
export type SlipChange = z.infer<typeof SlipChange>;

export type Slip = Schedule & {
  before: { earliest_launch: string; slack_days: number };
  moved: { task: string; from: string; to: string; delta_days: number }[];
  gates_moved: { gate: string; from: string; to: string }[];
};

/** Run the schedule before and after one change and report what moves (PRD section 9.2). */
export function simulateSlip(t: LoadedTemplate, snapshot: unknown, mode: Mode, changeRaw: unknown): Slip {
  const change = SlipChange.parse(changeRaw);
  const before = run(t, snapshot, mode);
  let snapAfter = snapshot;
  const o: { days?: Map<string, number>; notBefore?: Map<string, number> } = {};
  if (change.kind === 'launch_date') {
    snapAfter = { ...(snapshot as Record<string, unknown>), launch_date: change.date };
  } else {
    if (!t.byKey.has(change.task)) throw new Error(`slip names an unknown task: ${change.task}`);
    if (before.tasks.find((x) => x.key === change.task)!.done) throw new Error(`slip names a done task: ${change.task}`);
    if (change.kind === 'duration' && mode.mode === 'plan' && change.days < 1) throw new Error('a plan-mode duration is at least 1 day');
    if (change.kind === 'duration') o.days = new Map([[change.task, change.days]]);
    else o.notBefore = new Map([[change.task, toDayNumber(change.date)]]);
  }
  const after = run(t, snapAfter, mode, o);
  const was = new Map(before.tasks.map((x) => [x.key, x.ready_on]));
  const moved = after.tasks
    .filter((x) => was.get(x.key) !== x.ready_on)
    .map((x) => ({
      task: x.key,
      from: was.get(x.key)!,
      to: x.ready_on,
      delta_days: toDayNumber(x.ready_on) - toDayNumber(was.get(x.key)!),
    }));
  const L0 = toDayNumber(before.launch_date);
  const L1 = toDayNumber(after.launch_date);
  const gates_moved =
    L0 === L1
      ? []
      : t.gates.map((g) => ({ gate: g.key, from: fromDayNumber(L0 - g.offset_days), to: fromDayNumber(L1 - g.offset_days) }));
  return { ...after, before: { earliest_launch: before.earliest_launch, slack_days: before.slack_days }, moved, gates_moved };
}
