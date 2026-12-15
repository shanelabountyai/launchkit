import { describe, expect, it } from 'vitest';
import { DETAIL_CODES, REASONS, RESULT_CODES } from '@/lib/launch';
import { DETAIL, EVENT, OUTCOME, REASON, RESULT, SEVERITY, STATE, STATUS, TASK, VOTE, bpsText, detailLine, resultLine } from '@/app/o/[org]/launches/words';

// PHASE-3-PLAN 3.0, DESIGN-BRIEF 5.1 and 5.7: every code a page shows has words, in one file, and formatting never
// computes a status. This needs no database.

describe('launch words', () => {
  it('every result, detail and reason code of the closed sets has words', () => {
    for (const c of RESULT_CODES) expect(RESULT[c], c).toMatch(/\w/);
    for (const c of DETAIL_CODES) expect(DETAIL[c], c).toMatch(/\w/);
    for (const c of REASONS) expect(REASON[c], c).toMatch(/\w/);
  });

  it('every state, status, task status, vote, outcome, severity and event type has words', () => {
    for (const s of ['none', 'draft', 'planning', 'readiness', 'decision', 'go', 'launched', 'on_hold', 'closed', 'cancelled'] as const) expect(STATE[s]).toMatch(/\w/);
    for (const s of ['ready', 'at_risk', 'not_ready', 'upcoming', 'met', 'met_late', 'unmet', 'pending'] as const) expect(STATUS[s]).toMatch(/\w/);
    for (const s of ['not_started', 'in_progress', 'blocked', 'done'] as const) expect(TASK[s]).toMatch(/\w/);
    for (const s of ['go', 'go_with_conditions', 'no_go'] as const) expect(VOTE[s]).toMatch(/\w/);
    for (const s of ['go', 'conditional_go', 'no_go', 'hold'] as const) expect(OUTCOME[s]).toMatch(/\w/);
    for (const s of ['not_ready', 'at_risk', 'off'] as const) expect(SEVERITY[s]).toMatch(/\w/);
    expect(Object.keys(EVENT).sort()).toEqual(
      ['cancel', 'close', 'create', 'decide', 'hold', 'mark_launched', 'meet_condition', 'move_launch_date', 'open_decision', 'open_readiness', 'resume', 'set_raci', 'submit_plan', 'update_task', 'vote'].sort(),
    );
  });

  it('a result line keeps the code beside the words; a detail line lists its items', () => {
    expect(resultLine('OK')).toBe('Applied (OK)');
    expect(resultLine('PRECONDITION_FAILED')).toBe('Refused: a precondition failed (PRECONDITION_FAILED)');
    expect(detailLine({ code: 'VOTES_MISSING', items: ['legal'] })).toBe('Votes missing (VOTES_MISSING): legal');
    expect(detailLine({ code: 'CONDITIONS_REQUIRED', items: [] })).toBe('Conditions required (CONDITIONS_REQUIRED)');
  });

  it('basis points are shown as a percentage by integer arithmetic, never rounded up', () => {
    expect(bpsText(10000)).toBe('100%');
    expect(bpsText(5000)).toBe('50%');
    expect(bpsText(3333)).toBe('33.33%');
    expect(bpsText(5)).toBe('0.05%');
    expect(bpsText(0)).toBe('0%');
    expect(bpsText(null)).toBe('no tasks');
  });
});
