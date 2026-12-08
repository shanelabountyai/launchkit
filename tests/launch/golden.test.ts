// Every golden case from the PRD, through the engines (the same runner as `npm run launch:eval`).
import { describe, expect, it } from 'vitest';
import { runAll } from '../../scripts/launch/cases';

const outcomes = runAll();

describe('golden cases', () => {
  it('there are 36, as PRD section 15 lists', () => expect(outcomes).toHaveLength(36));
  for (const o of outcomes) it(`${o.id} (${o.family})`, () => expect(o.problems).toEqual([]));
});
