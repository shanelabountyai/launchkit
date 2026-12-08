// Readiness (PRD section 6): five reason codes in a fixed order, severities as data, status per workstream and overall.
import { z } from 'zod';
import { toDayNumber } from './day';
import { gatesFor } from './gates';
import { idiv, uniqSorted } from './num';
import { derive, type Derived } from './snapshot';
import type { CodeItems, LoadedTemplate } from './template';

export const REASONS = [
  'MISSING_ACCOUNTABLE',
  'OVERDUE_CRITICAL',
  'BLOCKED_DEPENDENCY',
  'UNMET_GATE_CRITERION',
  'OVERDUE_TASK',
] as const;
export type Reason = (typeof REASONS)[number];
export type Status = 'ready' | 'at_risk' | 'not_ready';

const Severity = z.enum(['not_ready', 'at_risk', 'off']);
export const ReadinessRules = z.object({
  illustrative: z.boolean().optional(),
  note: z.string().optional(),
  severity: z.object({
    MISSING_ACCOUNTABLE: Severity,
    OVERDUE_CRITICAL: Severity,
    BLOCKED_DEPENDENCY: Severity,
    UNMET_GATE_CRITERION: Severity,
    OVERDUE_TASK: Severity,
  }),
});
export type ReadinessRules = z.infer<typeof ReadinessRules>;

export type WorkstreamReadiness = { key: string; status: Status; done_bps: number | null; reasons: CodeItems<Reason>[] };
export type Readiness = { overall: Status; not_ready: string[]; at_risk: string[]; workstreams: WorkstreamReadiness[] };

const RANK: Record<Status, number> = { ready: 0, at_risk: 1, not_ready: 2 };

export function readinessFor(t: LoadedTemplate, rulesRaw: unknown, d: Derived, today: number): Readiness {
  const rules = ReadinessRules.parse(rulesRaw);
  const items = new Map<string, Map<Reason, string[]>>(t.wsOrder.map((w) => [w, new Map()]));
  const add = (ws: string, code: Reason, item: string | null) => {
    if (rules.severity[code] === 'off') return;
    const m = items.get(ws)!;
    const list = m.get(code) ?? [];
    if (item !== null) list.push(item);
    m.set(code, list);
  };
  const overdue = (k: string) => !d.done(k) && today > d.due(k);

  for (const w of t.wsOrder) if (!d.hasA(w)) add(w, 'MISSING_ACCOUNTABLE', null);
  for (const k of t.order) {
    const x = t.byKey.get(k)!;
    if (overdue(k)) add(x.workstream, x.critical ? 'OVERDUE_CRITICAL' : 'OVERDUE_TASK', k);
    if (d.done(k)) continue;
    for (const dep of x.depends_on) {
      if (!d.done(dep) && (d.state(dep).status === 'blocked' || overdue(dep))) add(x.workstream, 'BLOCKED_DEPENDENCY', `${k}:${dep}`);
    }
  }
  for (const g of gatesFor(t, d, today)) {
    if (g.status === 'upcoming') continue;
    for (const c of g.criteria) if (c.status === 'unmet') for (const w of c.attributed) add(w, 'UNMET_GATE_CRITERION', c.id);
  }

  const workstreams = t.wsOrder.map((w): WorkstreamReadiness => {
    const m = items.get(w)!;
    const reasons = REASONS.filter((c) => m.has(c)).map((code) => ({ code, items: uniqSorted(m.get(code)!) }));
    let status: Status = 'ready';
    if (reasons.some((r) => rules.severity[r.code] === 'not_ready')) status = 'not_ready';
    else if (reasons.length) status = 'at_risk';
    const tasks = t.order.filter((k) => t.byKey.get(k)!.workstream === w);
    const done = tasks.filter((k) => d.done(k)).length;
    return { key: w, status, done_bps: tasks.length ? idiv(done * 10000, tasks.length) : null, reasons };
  });
  const overall = workstreams.reduce<Status>((acc, ws) => (RANK[ws.status] > RANK[acc] ? ws.status : acc), 'ready');
  return {
    overall,
    not_ready: workstreams.filter((w) => w.status === 'not_ready').map((w) => w.key),
    at_risk: workstreams.filter((w) => w.status === 'at_risk').map((w) => w.key),
    workstreams,
  };
}

export function readiness(t: LoadedTemplate, rules: unknown, snapshot: unknown, today: string): Readiness {
  const n = toDayNumber(today);
  return readinessFor(t, rules, derive(t, snapshot, n).d, n);
}
