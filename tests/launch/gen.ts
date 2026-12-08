// Generated templates for the property tests. Acyclic: a task depends only on tasks earlier in a hidden permutation.
// Cyclic: the same plus a planted loop.
import type { rng } from './rand';
import { shuffle } from './rand';

type R = ReturnType<typeof rng>;
export type GenTask = { key: string; workstream: string; title: string; duration_days: number; due_offset_days: number; critical: boolean; depends_on: string[] };

export function genTemplate(r: R, opts: { cycle: boolean }) {
  const n = r.int(2, 14);
  const keys = shuffle(Array.from({ length: n }, (_, i) => `t${String(i).padStart(2, '0')}.${['a', 'b', 'c'][r.int(0, 2)]}`), r);
  const tasks: GenTask[] = keys.map((key, i) => {
    const deps = new Set<string>();
    for (let j = 0; j < i; j++) if (r.next() < 0.3) deps.add(keys[j]!);
    return { key, workstream: ['w1', 'w2', 'w3'][r.int(0, 2)]!, title: key, duration_days: r.int(1, 9), due_offset_days: r.int(1, 40), critical: r.next() < 0.3, depends_on: [...deps] };
  });
  let planted: string[] = [];
  if (opts.cycle) {
    const k = r.int(1, Math.min(4, n));
    planted = shuffle(keys, r).slice(0, k);
    for (let i = 0; i < k; i++) {
      const t = tasks.find((x) => x.key === planted[i])!;
      const next = planted[(i + 1) % k]!;
      if (!t.depends_on.includes(next)) t.depends_on.push(next);
    }
  }
  return {
    template: {
      key: 'gen', version: 1, kind: 'product' as const,
      workstreams: [{ key: 'w1', name: 'W1' }, { key: 'w2', name: 'W2' }, { key: 'w3', name: 'W3' }],
      tasks, gates: [{ key: 'g0', label: 'Launch day', offset_days: 0, criteria: [] }],
    },
    planted,
  };
}
