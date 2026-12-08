// Schedule properties over generated acyclic templates, plan mode.
import { describe, expect, it } from 'vitest';
import { schedule, simulateSlip } from '../../src/lib/launch/schedule';
import { loadTemplate } from '../../src/lib/launch/template';
import { toDayNumber } from '../../src/lib/launch/day';
import { genTemplate } from './gen';
import { rng } from './rand';

const SEED = 20261209;

describe(`schedule properties, seed ${SEED}, 300 templates`, () => {
  it('starts after dependencies, floats at least the least, a non-empty path, and slips never pull work earlier', () => {
    const r = rng(SEED);
    for (let n = 0; n < 300; n++) {
      const t = loadTemplate(genTemplate(r, { cycle: false }).template);
      const snap = { launch_date: '2027-06-01', plan_start: '2027-04-01', raci: {}, tasks: {} };
      const s = schedule(t, snap, { mode: 'plan' });
      const by = new Map(s.tasks.map((x) => [x.key, x]));
      for (const x of s.tasks) {
        for (const d of t.byKey.get(x.key)!.depends_on) expect(toDayNumber(x.start!)).toBeGreaterThanOrEqual(toDayNumber(by.get(d)!.ready_on));
      }
      const least = Math.min(...s.tasks.map((x) => x.float_days!));
      for (const x of s.tasks) expect(x.float_days!).toBeGreaterThanOrEqual(least);
      expect(s.critical_path.length).toBeGreaterThan(0);
      expect(s.slack_days).toBe(least);
      const victim = t.order[r.int(0, t.order.length - 1)]!;
      const slip = simulateSlip(t, snap, { mode: 'plan' }, { kind: 'duration', task: victim, days: t.byKey.get(victim)!.duration_days + r.int(1, 10) });
      for (const m of slip.moved) expect(m.delta_days).toBeGreaterThan(0);
      expect(slip.moved.map((m) => m.task)).toContain(victim);
    }
  });
});
