import type { DetailCode, LaunchState, Reason, ResultCode } from '@/lib/launch';
import { idiv } from '@/lib/launch/num';

// Words for every code a launch page shows (DESIGN-BRIEF 5.1, 5.7). Display only: nothing here computes a status, a
// date or a check; the engines do. Imported by server pages and by the one client form, so it imports types and the
// integer helper only.

export const STATE: Record<LaunchState, string> = {
  none: 'Not created',
  draft: 'Draft',
  planning: 'Planning',
  readiness: 'Readiness',
  decision: 'Go/no-go meeting',
  go: 'Go',
  launched: 'Launched',
  on_hold: 'On hold',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

/** Readiness, gate and criterion statuses (PRD 6.3, 7.1). */
export const STATUS = {
  ready: 'Ready',
  at_risk: 'At risk',
  not_ready: 'Not ready',
  upcoming: 'Upcoming',
  pending: 'Pending',
  met: 'Met',
  met_late: 'Met late',
  unmet: 'Unmet',
} as const;

export const TASK = { not_started: 'Not started', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' } as const;
export const VOTE = { go: 'Go', go_with_conditions: 'Go with conditions', no_go: 'No-go' } as const;
export const OUTCOME = { go: 'Go', conditional_go: 'Conditional go', no_go: 'No-go', hold: 'Hold' } as const;
export const SEVERITY = { not_ready: 'not ready', at_risk: 'at risk', off: 'off' } as const;
export const RACI_ROLE = { R: 'Responsible', A: 'Accountable', C: 'Consulted', I: 'Informed' } as const;

/** PRD 6.2: the readiness reasons. */
export const REASON: Record<Reason, string> = {
  MISSING_ACCOUNTABLE: 'No Accountable named',
  OVERDUE_CRITICAL: 'Critical task overdue',
  BLOCKED_DEPENDENCY: 'Waiting on a blocked or overdue task',
  UNMET_GATE_CRITERION: 'Gate criterion unmet',
  OVERDUE_TASK: 'Task overdue',
};

/** PRD 4.3: the result codes. */
export const RESULT: Record<ResultCode, string> = {
  OK: 'Applied',
  INVALID_PAYLOAD: 'Refused: the request is not valid',
  OUT_OF_ORDER: 'Refused: dated before the last applied event',
  INVALID_TRANSITION: 'Refused: not allowed in this state',
  NOT_PERMITTED: 'Refused: your launch role may not do this',
  PRECONDITION_FAILED: 'Refused: a precondition failed',
};

/** PRD 11.2: the detail codes. */
export const DETAIL: Record<DetailCode, string> = {
  MISSING_ACCOUNTABLE: 'Workstreams with no Accountable',
  VOTES_MISSING: 'Votes missing',
  NO_GO_VOTE_PRESENT: 'A no-go vote stands',
  CONDITIONS_REQUIRED: 'Conditions required',
  CONDITION_INVALID: 'Condition not valid',
  OVERRIDE_REASON_REQUIRED: 'Override reason required: readiness is not ready',
  REASON_REQUIRED: 'Reason required',
  NEW_DATE_INVALID: 'The new date must be after the day of the event',
  BEFORE_LAUNCH_DATE: 'Before the launch date',
  CONDITIONS_OPEN: 'Conditions still open',
};

export const EVENT = {
  create: 'Create',
  submit_plan: 'Submit plan',
  set_raci: 'Set RACI',
  open_readiness: 'Open readiness',
  update_task: 'Update task',
  move_launch_date: 'Move launch date',
  open_decision: 'Open go/no-go meeting',
  vote: 'Vote',
  decide: 'Decide',
  meet_condition: 'Meet condition',
  mark_launched: 'Mark launch day',
  close: 'Close launch',
  hold: 'Hold',
  resume: 'Resume',
  cancel: 'Cancel launch',
} as const;

/** "Refused: a precondition failed (PRECONDITION_FAILED)": the words, with the code beside them. */
export const resultLine = (code: string) => `${RESULT[code as ResultCode] ?? code} (${code})`;

/** "Votes missing (VOTES_MISSING): legal". */
export function detailLine(d: { code: string; items: readonly string[] }) {
  const head = `${DETAIL[d.code as DetailCode] ?? d.code} (${d.code})`;
  return d.items.length ? `${head}: ${d.items.join(', ')}` : head;
}

export const words = (s: string | null | undefined) => (s ? s.replaceAll('_', ' ') : '—');

/** Basis points as a percentage, by integer division (PRD 6.3 done share). */
export function bpsText(bps: number | null): string {
  if (bps === null) return 'no tasks';
  const whole = idiv(bps, 100);
  const rest = bps - whole * 100;
  return rest === 0 ? `${whole}%` : `${whole}.${String(rest).padStart(2, '0')}%`;
}
