import { describe, expect, it } from 'vitest';
import { toInput } from '@/app/o/[org]/launches/forms';

// The launch form's FormData → action input (D-053, D-060): empty fields are absent, `[]` fields are arrays, and the
// decision form's condition rows become objects, a wholly empty row dropped. Needs no database.
const fd = (pairs: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of pairs) f.append(k, v);
  return f;
};

describe('toInput', () => {
  it('leaves out empty fields so optional payload fields are absent', () => {
    expect(toInput(fd([['launchId', 'L'], ['task', 'pmm.brief'], ['status', ''], ['remainingDays', ''], ['note', 'Brief sent']]))).toEqual({ launchId: 'L', task: 'pmm.brief', note: 'Brief sent' });
  });

  it('turns name[] fields into arrays, and a listed array with nothing ticked into []', () => {
    expect(toInput(fd([['role', 'C'], ['people[]', 'u1'], ['people[]', 'u2']]), ['people'])).toEqual({ role: 'C', people: ['u1', 'u2'] });
    expect(toInput(fd([['role', 'C']]), ['people'])).toEqual({ role: 'C', people: [] });
  });

  it('builds condition rows in index order and drops a wholly empty row', () => {
    const f = fd([
      ['outcome', 'conditional_go'],
      ['conditions.1.id', ''], ['conditions.1.text', ''], ['conditions.1.owner', ''], ['conditions.1.due', ''],
      ['conditions.0.id', 'c1'], ['conditions.0.text', ' Legal review done before launch '], ['conditions.0.owner', 'u-ines'], ['conditions.0.due', '2027-04-11'],
    ]);
    expect(toInput(f)).toEqual({ outcome: 'conditional_go', conditions: [{ id: 'c1', text: 'Legal review done before launch', owner: 'u-ines', due: '2027-04-11' }] });
    expect(toInput(fd([['outcome', 'go'], ['conditions.0.id', ''], ['conditions.0.due', '']]))).toEqual({ outcome: 'go' });
    // A row with an empty owner keeps its other fields; the owner is absent, so the engine judges it (D-068).
    expect(toInput(fd([['conditions.0.id', 'c1'], ['conditions.0.text', 'QA done'], ['conditions.0.owner', ''], ['conditions.0.due', '2027-04-11']]))).toEqual({ conditions: [{ id: 'c1', text: 'QA done', due: '2027-04-11' }] });
  });
});
