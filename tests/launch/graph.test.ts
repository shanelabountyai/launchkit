// Graph properties over generated templates (seed 20261208; counts fixed in PHASE-1-PLAN decision 3).
import { describe, expect, it } from 'vitest';
import { validateTemplate } from '../../src/lib/launch/template';
import { genTemplate } from './gen';
import { rng, shuffle } from './rand';

const SEED = 20261208;
const COUNT = 500;

describe(`generated graphs, seed ${SEED}`, () => {
  it(`${COUNT} acyclic templates: valid, dependencies first, order independent of listing order`, () => {
    const r = rng(SEED);
    for (let n = 0; n < COUNT; n++) {
      const { template } = genTemplate(r, { cycle: false });
      const v = validateTemplate(template);
      expect(v.codes).toEqual([]);
      const pos = new Map(v.order.map((k, i) => [k, i]));
      expect(pos.size).toBe(template.tasks.length);
      for (const t of template.tasks) for (const d of t.depends_on) expect(pos.get(d)!).toBeLessThan(pos.get(t.key)!);
      const again = validateTemplate({ ...template, tasks: shuffle(template.tasks, r) });
      expect(again.order).toEqual(v.order);
    }
  });

  it(`${COUNT} templates with a planted cycle: refused with CYCLE, and the walk is a real cycle`, () => {
    const r = rng(SEED + 1);
    for (let n = 0; n < COUNT; n++) {
      const { template } = genTemplate(r, { cycle: true });
      const v = validateTemplate(template);
      const cyc = v.codes.find((c) => c.code === 'CYCLE');
      expect(cyc).toBeDefined();
      const walk = cyc!.items;
      expect(walk.length).toBeGreaterThanOrEqual(2);
      expect(walk[0]).toBe(walk[walk.length - 1]);
      expect(new Set(walk.slice(1)).size).toBe(walk.length - 1);
      const deps = new Map(template.tasks.map((t) => [t.key, t.depends_on]));
      for (let i = 0; i + 1 < walk.length; i++) expect(deps.get(walk[i]!)).toContain(walk[i + 1]);
      expect(v.message).toBe(walk.join(' depends on '));
    }
  });
});
