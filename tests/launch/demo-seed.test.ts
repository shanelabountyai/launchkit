// PHASE-4-PLAN 4.2: the four demo launches, replayed through the engines on the pinned day, equal the values derived
// by hand in fixtures/demo/DERIVATION.md (the same runner as `npm run launch:demo`). No database; the seeded launches
// are read back through the store in tests/integration/launch-seed.test.ts.
import { describe, expect, it } from 'vitest';
import { demo, runDemo } from '../../scripts/launch/demo';

const runs = runDemo();

describe('demo launches (fixtures/demo/launches.json)', () => {
  it('has the four launches PHASE-4-PLAN 4.2 names, read on 2027-03-08', () => {
    expect(demo.today).toBe('2027-03-08');
    expect(runs.map((x) => x.l.key)).toEqual(['ready', 'at_risk', 'slipping', 'meeting']);
  });

  for (const x of runs) it(`${x.l.key}: the engines give the hand-derived values`, () => expect(x.problems).toEqual([]));

  it('one is ready, one at risk, one must move, one is in a meeting with a refused decision', () => {
    const [ready, atRisk, slipping, meeting] = runs.map((x) => x.out as Record<string, any>); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(ready!.readiness.overall).toBe('ready');
    expect(atRisk!.readiness.overall).toBe('at_risk');
    // the at-risk launch's overdue task is not a critical one
    expect(atRisk!.readiness.workstreams.flatMap((w: { reasons: { code: string }[] }) => w.reasons.map((r) => r.code))).toContain('OVERDUE_TASK');
    expect(atRisk!.readiness.workstreams.flatMap((w: { reasons: { code: string }[] }) => w.reasons.map((r) => r.code))).not.toContain('OVERDUE_CRITICAL');
    expect(slipping!.schedule.launch_must_move_days).toBeGreaterThan(0);
    expect(slipping!.schedule.critical_path).toEqual(['legal.trademark']);
    expect(meeting!.state).toBe('decision');
    expect(Object.keys(meeting!.details)).toEqual(['11']);
    expect(runs[3]!.l.events[10]!.type).toBe('decide');
  });

  it('every person is invented, on example.com, and every actor and named person is one of them', () => {
    const ids = new Set(demo.people.map((p) => p.id));
    for (const p of demo.people) expect(p.email).toMatch(/^[a-z]+\.[a-z]+@example\.com$/);
    for (const l of demo.launches) {
      for (const e of l.events) {
        expect(ids.has(e.actor), `${l.key} #${e.seq}`).toBe(true);
        for (const id of JSON.stringify(e.payload).match(/"p\.[a-z]+"/g) ?? []) expect(ids.has(JSON.parse(id))).toBe(true);
      }
    }
  });

  it('every event is dated on or before the pinned day, and in order, so none is OUT_OF_ORDER', () => {
    for (const l of demo.launches) {
      const days = l.events.map((e) => e.on);
      expect([...days].sort()).toEqual(days);
      expect(days.at(-1)! <= demo.today).toBe(true);
      expect(l.events.map((e) => e.seq)).toEqual(l.events.map((_, i) => i + 1));
    }
  });
});
