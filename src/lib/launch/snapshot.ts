// A launch snapshot (PRD section 6.1) and the derived dates every engine shares.
import { z } from 'zod';
import { Day, toDayNumber } from './day';
import type { LoadedTemplate } from './template';

export const TaskStatus = z.enum(['not_started', 'in_progress', 'blocked', 'done']);
export type TaskStatus = z.infer<typeof TaskStatus>;

export const TaskState = z.object({
  status: TaskStatus,
  done_on: Day.optional(),
  remaining_days: z.number().int().min(0).optional(),
});
export type TaskState = z.infer<typeof TaskState>;

export const RaciEntry = z.object({
  R: z.array(z.string()).default([]),
  A: z.array(z.string()).max(1).default([]),
  C: z.array(z.string()).default([]),
  I: z.array(z.string()).default([]),
});
export type RaciEntry = z.infer<typeof RaciEntry>;

export const SnapshotSchema = z.object({
  template: z.string().optional(),
  launch_date: Day,
  plan_start: Day.optional(),
  raci: z.record(z.string(), RaciEntry).default({}),
  tasks: z.record(z.string(), TaskState).default({}),
});
export type Snapshot = z.infer<typeof SnapshotSchema>;

export type Derived = {
  L: number;
  state: (task: string) => TaskState;
  due: (task: string) => number;
  done: (task: string) => boolean;
  doneDay: (task: string) => number | null;
  hasA: (ws: string) => boolean;
};

/** Parse and check a snapshot against a template. `today`, when given, must not be before any done_on. */
export function derive(t: LoadedTemplate, raw: unknown, today?: number): { snap: Snapshot; d: Derived } {
  const snap = SnapshotSchema.parse(raw);
  for (const [k, s] of Object.entries(snap.tasks)) {
    if (!t.byKey.has(k)) throw new Error(`snapshot names an unknown task: ${k}`);
    if ((s.status === 'done') !== (s.done_on !== undefined)) throw new Error(`task ${k}: done needs done_on, and only done has it`);
    if (s.done_on !== undefined && today !== undefined && toDayNumber(s.done_on) > today) {
      throw new Error(`task ${k}: done_on ${s.done_on} is after today`);
    }
  }
  const L = toDayNumber(snap.launch_date);
  const state = (k: string): TaskState => snap.tasks[k] ?? { status: 'not_started' };
  const d: Derived = {
    L,
    state,
    due: (k) => L - t.byKey.get(k)!.due_offset_days,
    done: (k) => state(k).status === 'done',
    doneDay: (k) => {
      const s = state(k);
      return s.status === 'done' && s.done_on ? toDayNumber(s.done_on) : null;
    },
    hasA: (ws) => (snap.raci[ws]?.A.length ?? 0) > 0,
  };
  return { snap, d };
}
