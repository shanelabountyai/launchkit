// Every event type, in every state, from every kind of actor, against the PRD section 4.2 table, which is written out
// again here (not imported from the engine) so a missing or extra transition cannot hide.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadTemplate, replay } from '../../src/lib/launch/index';

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const t = loadTemplate(json('config/launchkit/templates/mini-launch.v1.json'));
const config = { rules: json('config/launchkit/readiness-rules.json'), policy: json('config/launchkit/decision-policy.json') };

const ev = (seq: number, on: string, actor: string, type: string, payload: object = {}) => ({ seq, on, actor, type, payload });
const create = ev(1, '2027-03-01', 'p.imani', 'create', { name: 'N', kind: 'product', launch_date: '2027-04-12', sponsor: 'p.odile', approver: 'p.wen' });
const base = [
  create, ev(2, '2027-03-01', 'p.imani', 'submit_plan'),
  ev(3, '2027-03-01', 'p.imani', 'set_raci', { workstream: 'pmm', role: 'A', people: ['p.bram'] }),
  ev(4, '2027-03-01', 'p.imani', 'set_raci', { workstream: 'legal', role: 'A', people: ['p.ines'] }),
  ev(5, '2027-03-02', 'p.imani', 'open_readiness'),
];
const decision = [...base, ev(6, '2027-04-08', 'p.imani', 'open_decision')];
const go = [
  ...decision,
  ev(7, '2027-04-08', 'p.bram', 'vote', { workstream: 'pmm', vote: 'go' }),
  ev(8, '2027-04-08', 'p.ines', 'vote', { workstream: 'legal', vote: 'go' }),
  ev(9, '2027-04-08', 'p.wen', 'decide', {
    outcome: 'conditional_go', override_reason: 'brief late, accepted',
    conditions: [{ id: 'c1', text: 'Review done', owner: 'p.ines', due: '2027-04-11' }],
  }),
];
const launched = [...go, ev(10, '2027-04-12', 'p.imani', 'mark_launched')];
const PREFIX: Record<string, object[]> = {
  none: [], draft: [create], planning: base.slice(0, 4), readiness: base, decision, go, launched,
  closed: [...launched, ev(11, '2027-04-12', 'p.ines', 'meet_condition', { condition: 'c1' }), ev(12, '2027-04-12', 'p.imani', 'close')],
  on_hold: [...base, ev(6, '2027-03-05', 'p.odile', 'hold', { reason: 'r' })],
  cancelled: [...base, ev(6, '2027-03-05', 'p.odile', 'cancel', { reason: 'r' })],
};

// PRD 4.2: allowed states and who may send each event (lead p.imani, sponsor p.odile, approver p.wen,
// pmm's A p.bram, legal's A p.ines who owns condition c1, and a stranger p.zed).
const TABLE: Record<string, { states: string[]; who: string[]; payload: object }> = {
  create: { states: ['none'], who: ['p.imani', 'p.odile', 'p.wen', 'p.bram', 'p.ines', 'p.zed'], payload: { name: 'M', kind: 'rebrand', launch_date: '2027-05-01', sponsor: 'p.odile', approver: 'p.wen' } },
  submit_plan: { states: ['draft'], who: ['p.imani'], payload: {} },
  set_raci: { states: ['draft', 'planning', 'readiness'], who: ['p.imani'], payload: { workstream: 'pmm', role: 'C', people: ['p.zed'] } },
  open_readiness: { states: ['planning'], who: ['p.imani'], payload: {} },
  update_task: { states: ['planning', 'readiness', 'decision', 'go'], who: ['p.imani', 'p.bram'], payload: { task: 'pmm.brief', note: 'n' } },
  move_launch_date: { states: ['planning', 'readiness', 'on_hold', 'go'], who: ['p.imani'], payload: { new_date: '2027-05-03' } },
  open_decision: { states: ['readiness'], who: ['p.imani'], payload: {} },
  vote: { states: ['decision'], who: ['p.bram'], payload: { workstream: 'pmm', vote: 'go' } },
  decide: { states: ['decision'], who: ['p.wen'], payload: { outcome: 'hold', reason: 'r' } },
  meet_condition: { states: ['go', 'launched'], who: ['p.imani', 'p.ines'], payload: { condition: 'c1' } },
  mark_launched: { states: ['go'], who: ['p.imani'], payload: {} },
  close: { states: ['launched'], who: ['p.imani'], payload: {} },
  hold: { states: ['planning', 'readiness', 'decision', 'go'], who: ['p.imani', 'p.odile'], payload: { reason: 'r' } },
  resume: { states: ['on_hold'], who: ['p.imani', 'p.odile'], payload: {} },
  cancel: { states: ['draft', 'planning', 'readiness', 'decision', 'go', 'on_hold'], who: ['p.odile'], payload: { reason: 'r' } },
};
const ACTORS = ['p.imani', 'p.odile', 'p.wen', 'p.bram', 'p.ines', 'p.zed'];
const HAS_C1 = new Set(['go', 'launched', 'closed']);

describe('lifecycle table (PRD 4.2), every cell', () => {
  let cells = 0;
  for (const [state, prefix] of Object.entries(PREFIX)) {
    it(`prefix reaches ${state}`, () => {
      const r = replay(t, config, prefix);
      expect(r.log.every((l) => l.code === 'OK')).toBe(true);
      expect(r.state).toBe(state);
    });
    for (const [type, row] of Object.entries(TABLE)) {
      for (const actor of ACTORS) {
        cells += 1;
        it(`${state} / ${type} / ${actor}`, () => {
          const probe = ev(100, '2027-04-12', actor, type, row.payload);
          const code = replay(t, config, [...prefix, probe]).log.at(-1)!.code;
          if (type === 'meet_condition' && !HAS_C1.has(state)) expect(code).toBe('INVALID_PAYLOAD');
          else if (!row.states.includes(state)) expect(code).toBe('INVALID_TRANSITION');
          else if (!row.who.includes(actor)) expect(code).toBe('NOT_PERMITTED');
          else expect(['OK', 'PRECONDITION_FAILED']).toContain(code);
        });
      }
    }
  }
  it('covers 10 states × 15 events × 6 actors', () => expect(cells).toBe(900));
});
