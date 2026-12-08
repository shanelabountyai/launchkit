// Same inputs → byte-identical canonical output, across runs and across shuffled task, key and event order.
// Workstream order is template order by design (PRD section 3 rule 7), so it is not shuffled here (D-034).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canonical, loadTemplate, readiness, replay, schedule, simulateSlip } from '../../src/lib/launch/index';
import { rng, shuffle } from './rand';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const product = json('config/launchkit/templates/product-launch.v1.json');
const mini = json('config/launchkit/templates/mini-launch.v1.json');
const rules = json('config/launchkit/readiness-rules.json');
const policy = json('config/launchkit/decision-policy.json');
const snaps = json('fixtures/golden/snapshots.json').snapshots;
const lc = json('fixtures/golden/lifecycle.json').cases;

function shuffleKeys(v: unknown, r: ReturnType<typeof rng>): unknown {
  if (Array.isArray(v)) return v.map((x) => shuffleKeys(x, r));
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(shuffle(Object.entries(v), r).map(([k, x]) => [k, shuffleKeys(x, r)]));
}

function outputs(productRaw: unknown, miniRaw: unknown, snapsRaw: Record<string, unknown>, events: unknown[][]) {
  const t = loadTemplate(productRaw);
  const m = loadTemplate(miniRaw);
  return canonical({
    rd: readiness(t, rules, snapsRaw.S1, '2027-02-26'),
    cp: schedule(t, snapsRaw.S1, { mode: 'as_of', today: '2027-02-26' }),
    sl: simulateSlip(t, snapsRaw.PLAN, { mode: 'plan' }, { kind: 'duration', task: 'legal.claims_review', days: 20 }),
    lc: events.map((ev) => replay(m, { rules, policy }, ev)),
  });
}

describe('determinism', () => {
  const events = lc.map((c: { input: { events: unknown[] } }) => c.input.events);
  const base = outputs(product, mini, snaps, events);

  it('two runs give the same bytes', () => expect(outputs(product, mini, snaps, events)).toBe(base));

  it('20 shuffles of task order, object keys and event order give the same bytes', () => {
    const r = rng(20261210);
    for (let n = 0; n < 20; n++) {
      const p = shuffleKeys({ ...product, tasks: shuffle(product.tasks, r) }, r);
      const m = shuffleKeys({ ...mini, tasks: shuffle(mini.tasks, r) }, r);
      const s = shuffleKeys(snaps, r) as Record<string, unknown>;
      const e = events.map((ev: unknown[]) => shuffle(ev, r).map((x) => shuffleKeys(x, r)));
      expect(outputs(p, m, s, e)).toBe(base);
    }
  });
});
