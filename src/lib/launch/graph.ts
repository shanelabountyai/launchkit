// Dependency graph: topological order and the cycle walk (PRD sections 5.2 and 8.2). Iterative; no recursion.
import { cmp } from './num';

export type Edges = ReadonlyMap<string, readonly string[]>; // task -> tasks it depends on (known ones only)

/** Kahn's sort, always removing the ready task with the smallest key. `remaining` is non-empty iff a cycle exists. */
export function topoOrder(nodes: readonly string[], deps: Edges): { order: string[]; remaining: string[] } {
  const keys = [...new Set(nodes)];
  const pending = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const k of keys) {
    const ds = [...new Set(deps.get(k) ?? [])];
    pending.set(k, ds.length);
    for (const d of ds) dependents.set(d, [...(dependents.get(d) ?? []), k]);
  }
  const ready = keys.filter((k) => pending.get(k) === 0);
  const order: string[] = [];
  while (ready.length > 0) {
    ready.sort(cmp);
    const next = ready.shift()!;
    order.push(next);
    for (const s of dependents.get(next) ?? []) {
      const left = (pending.get(s) ?? 0) - 1;
      pending.set(s, left);
      if (left === 0) ready.push(s);
    }
  }
  const done = new Set(order);
  return { order, remaining: keys.filter((k) => !done.has(k)).sort(cmp) };
}

/** Walk from the smallest remaining key along each node's smallest remaining dependency; return the first loop. */
export function findCycle(remaining: readonly string[], deps: Edges): string[] {
  if (remaining.length === 0) return [];
  const left = new Set(remaining);
  const firstSeen = new Map<string, number>();
  const path: string[] = [];
  let cur = [...remaining].sort(cmp)[0]!;
  while (!firstSeen.has(cur)) {
    firstSeen.set(cur, path.length);
    path.push(cur);
    const next = [...new Set(deps.get(cur) ?? [])].filter((d) => left.has(d)).sort(cmp)[0];
    if (next === undefined) throw new Error(`findCycle: ${cur} has no remaining dependency; not a cycle remainder`);
    cur = next;
  }
  return [...path.slice(firstSeen.get(cur)), cur];
}
