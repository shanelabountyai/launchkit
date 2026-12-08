// Gates (PRD section 7): gate dates from L, criterion status at `today`, and attribution of unmet criteria.
import { fromDayNumber, toDayNumber } from './day';
import { derive, type Derived } from './snapshot';
import type { LoadedTemplate } from './template';

export type CriterionStatus = 'met' | 'pending' | 'met_late' | 'unmet';
export type GateStatus = 'upcoming' | 'met' | 'met_late' | 'unmet';
export type GateResult = {
  key: string;
  label: string;
  date: string;
  status: GateStatus;
  criteria: { id: string; status: CriterionStatus; attributed: string[] }[];
};

type Criterion = LoadedTemplate['gates'][number]['criteria'][number];

function inScope(t: LoadedTemplate, scope: 'all' | string[]): string[] {
  return scope === 'all' ? t.wsOrder : t.wsOrder.filter((w) => scope.includes(w));
}

/** Satisfied now, on time, and the workstreams to blame if not satisfied. */
function judge(t: LoadedTemplate, d: Derived, c: Criterion, G: number): { now: boolean; onTime: boolean; blame: string[] } {
  if (c.kind === 'task_done') {
    const day = d.doneDay(c.task);
    return { now: day !== null, onTime: day !== null && day <= G, blame: [t.byKey.get(c.task)!.workstream] };
  }
  if (c.kind === 'accountable_named') {
    const missing = inScope(t, c.workstreams).filter((w) => !d.hasA(w));
    return { now: missing.length === 0, onTime: missing.length === 0, blame: missing };
  }
  const scope = new Set(inScope(t, c.workstreams));
  const set = t.order.filter((k) => {
    const x = t.byKey.get(k)!;
    return scope.has(x.workstream) && (!c.critical_only || x.critical) && d.due(k) <= G;
  });
  const notDone = set.filter((k) => !d.done(k));
  const blameSet = new Set(notDone.map((k) => t.byKey.get(k)!.workstream));
  return {
    now: notDone.length === 0,
    onTime: set.every((k) => (d.doneDay(k) ?? Number.MAX_SAFE_INTEGER) <= G),
    blame: t.wsOrder.filter((w) => blameSet.has(w)),
  };
}

export function gatesFor(t: LoadedTemplate, d: Derived, today: number): GateResult[] {
  return t.gates.map((g) => {
    const G = d.L - g.offset_days;
    const criteria = g.criteria.map((c) => {
      const j = judge(t, d, c, G);
      let status: CriterionStatus;
      if (G > today) status = j.now ? 'met' : 'pending';
      else status = !j.now ? 'unmet' : j.onTime ? 'met' : 'met_late';
      return { id: c.id, status, attributed: status === 'unmet' ? j.blame : [] };
    });
    let status: GateStatus = 'upcoming';
    if (G <= today) {
      if (criteria.some((c) => c.status === 'unmet')) status = 'unmet';
      else if (criteria.some((c) => c.status === 'met_late')) status = 'met_late';
      else status = 'met';
    }
    return { key: g.key, label: g.label, date: fromDayNumber(G), status, criteria };
  });
}

export function evaluateGates(t: LoadedTemplate, snapshot: unknown, today: string): GateResult[] {
  const n = toDayNumber(today);
  return gatesFor(t, derive(t, snapshot, n).d, n);
}
