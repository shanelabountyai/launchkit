// Regression tests for the Phase 1 code review (D-035 to D-037).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadTemplate, replay, simulateSlip } from '../../src/lib/launch/index';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const mini = loadTemplate(json('config/launchkit/templates/mini-launch.v1.json'));
const product = loadTemplate(json('config/launchkit/templates/product-launch.v1.json'));
const config = { rules: json('config/launchkit/readiness-rules.json'), policy: json('config/launchkit/decision-policy.json') };
const ev = (seq: number, on: string, actor: string, type: string, payload: object = {}) => ({ seq, on, actor, type, payload });
const head = [
  ev(1, '2027-03-01', 'p.imani', 'create', { name: 'N', kind: 'product', launch_date: '2027-04-12', sponsor: 'p.odile', approver: 'p.wen' }),
  ev(2, '2027-03-01', 'p.imani', 'submit_plan'),
];

describe('review fixes', () => {
  it('D-035: every copy of a repeated seq is refused, whatever the arrival order', () => {
    const a = ev(3, '2027-03-02', 'p.imani', 'set_raci', { workstream: 'pmm', role: 'A', people: ['p.one'] });
    const b = ev(3, '2027-03-02', 'p.imani', 'set_raci', { workstream: 'pmm', role: 'A', people: ['p.two'] });
    const x = replay(mini, config, [...head, a, b]);
    const y = replay(mini, config, [...head, b, a]);
    expect(x.log.map((l) => l.code)).toEqual(['OK', 'OK', 'INVALID_PAYLOAD', 'INVALID_PAYLOAD']);
    expect(x.raci.pmm!.A).toEqual([]);
    expect(y.raci).toEqual(x.raci);
  });

  it('D-035: a broken first copy still makes the second copy a repeat', () => {
    const r = replay(mini, config, [...head, { ...ev(3, '2027-03-02', 'p.imani', 'submit_plan'), on: 'nope' }, ev(3, '2027-03-02', 'p.imani', 'set_raci', { workstream: 'pmm', role: 'A', people: ['p.bram'] })]);
    expect(r.log.slice(2).map((l) => l.code)).toEqual(['INVALID_PAYLOAD', 'INVALID_PAYLOAD']);
  });

  it('D-036: new_launch_date only with no_go, conditions only with conditional_go', () => {
    const base = [...head,
      ev(3, '2027-03-01', 'p.imani', 'set_raci', { workstream: 'pmm', role: 'A', people: ['p.bram'] }),
      ev(4, '2027-03-01', 'p.imani', 'set_raci', { workstream: 'legal', role: 'A', people: ['p.ines'] }),
      ev(5, '2027-03-02', 'p.imani', 'open_readiness'), ev(6, '2027-03-03', 'p.imani', 'open_decision')];
    const code = (payload: object) => replay(mini, config, [...base, ev(7, '2027-03-03', 'p.wen', 'decide', payload)]).log.at(-1)!.code;
    expect(code({ outcome: 'hold', reason: 'r', new_launch_date: '2027-05-01' })).toBe('INVALID_PAYLOAD');
    expect(code({ outcome: 'go', conditions: [{ id: 'c1', text: 't', owner: 'p.ines', due: '2027-04-10' }] })).toBe('INVALID_PAYLOAD');
    expect(code({ outcome: 'no_go', reason: 'r', new_launch_date: '2027-05-01' })).toBe('OK');
  });

  it('D-037: a plan-mode slip duration is at least 1 day', () => {
    const snap = { launch_date: '2027-03-15', plan_start: '2027-02-01', raci: {}, tasks: {} };
    expect(() => simulateSlip(product, snap, { mode: 'plan' }, { kind: 'duration', task: 'pmm.messaging', days: 0 })).toThrow();
  });
});
