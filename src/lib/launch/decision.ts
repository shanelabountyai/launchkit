// Decision checks (PRD section 11): a closed set of detail codes, in order, all that apply.
import { z } from 'zod';
import { Day, toDayNumber } from './day';
import { uniqSorted } from './num';
import type { Status } from './readiness';
import type { CodeItems } from './template';

export const DETAIL_CODES = [
  'MISSING_ACCOUNTABLE',
  'VOTES_MISSING',
  'NO_GO_VOTE_PRESENT',
  'CONDITIONS_REQUIRED',
  'CONDITION_INVALID',
  'OVERRIDE_REASON_REQUIRED',
  'REASON_REQUIRED',
  'NEW_DATE_INVALID',
  'BEFORE_LAUNCH_DATE',
  'CONDITIONS_OPEN',
] as const;
export type DetailCode = (typeof DETAIL_CODES)[number];

export const DecisionPolicy = z.object({
  illustrative: z.boolean().optional(),
  note: z.string().optional(),
  require_all_votes: z.boolean(),
  no_go_vote_blocks_go: z.boolean(),
  override_reason_when_not_ready: z.boolean(),
});
export type DecisionPolicy = z.infer<typeof DecisionPolicy>;

export const Vote = z.object({ vote: z.enum(['go', 'go_with_conditions', 'no_go']), reason: z.string().optional() });
export type Vote = z.infer<typeof Vote>;
export const Condition = z.object({ id: z.string(), text: z.string(), owner: z.string(), due: Day });
export const Decision = z.object({
  outcome: z.enum(['go', 'conditional_go', 'no_go', 'hold']),
  reason: z.string().optional(),
  override_reason: z.string().optional(),
  conditions: z.array(Condition).optional(),
  new_launch_date: Day.optional(),
});
export type Decision = z.infer<typeof Decision>;

const filled = (s: string | undefined) => s !== undefined && s.trim().length > 0;

export function checkDecision(input: {
  workstreams: readonly string[];
  votes: Readonly<Record<string, Vote>>;
  readiness: Status;
  decision: Decision;
  launch_date: string;
  on: string;
  policy: unknown;
}): CodeItems<DetailCode>[] {
  const policy = DecisionPolicy.parse(input.policy);
  const dec = Decision.parse(input.decision);
  const isGo = dec.outcome === 'go' || dec.outcome === 'conditional_go';
  const L = toDayNumber(input.launch_date);
  const on = toDayNumber(input.on);
  const vote = (w: string) => input.votes[w]?.vote;
  const out: CodeItems<DetailCode>[] = [];

  const missing = input.workstreams.filter((w) => vote(w) === undefined);
  if (isGo && policy.require_all_votes && missing.length) out.push({ code: 'VOTES_MISSING', items: missing });
  const noGo = input.workstreams.filter((w) => vote(w) === 'no_go');
  if (isGo && policy.no_go_vote_blocks_go && noGo.length) out.push({ code: 'NO_GO_VOTE_PRESENT', items: noGo });
  const conditions = dec.conditions ?? [];
  const withConditions = input.workstreams.some((w) => vote(w) === 'go_with_conditions');
  if ((dec.outcome === 'conditional_go' && conditions.length === 0) || (dec.outcome === 'go' && withConditions)) {
    out.push({ code: 'CONDITIONS_REQUIRED', items: [] });
  }
  const seen = new Set<string>();
  const bad: string[] = [];
  for (const c of conditions) {
    const day = toDayNumber(c.due);
    if (!filled(c.id) || !filled(c.owner) || !filled(c.text) || seen.has(c.id) || day > L || day < on) bad.push(c.id);
    seen.add(c.id);
  }
  if (bad.length) out.push({ code: 'CONDITION_INVALID', items: uniqSorted(bad) });
  if (isGo && policy.override_reason_when_not_ready && input.readiness === 'not_ready' && !filled(dec.override_reason)) {
    out.push({ code: 'OVERRIDE_REASON_REQUIRED', items: [] });
  }
  if ((dec.outcome === 'no_go' || dec.outcome === 'hold') && !filled(dec.reason)) out.push({ code: 'REASON_REQUIRED', items: [] });
  if (dec.new_launch_date !== undefined && toDayNumber(dec.new_launch_date) <= on) out.push({ code: 'NEW_DATE_INVALID', items: [] });
  return out;
}
