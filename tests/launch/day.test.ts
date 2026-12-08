import { describe, expect, it } from 'vitest';
import { addDays, diffDays, fromDayNumber, isDay, monthLength, toDayNumber } from '../../src/lib/launch/day';
import { idiv } from '../../src/lib/launch/num';

describe('day arithmetic (PRD 8.1 known answers)', () => {
  it('pins the known answers', () => {
    expect(toDayNumber('1970-01-01')).toBe(0);
    expect(toDayNumber('2027-01-01')).toBe(20819);
    expect(isDay('2028-02-29')).toBe(true);
    expect(isDay('2027-02-29')).toBe(false);
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2027-03-15', -30)).toBe('2027-02-13');
    expect(diffDays('2027-02-01', '2027-03-15')).toBe(42);
  });

  it('refuses malformed days', () => {
    for (const s of ['2027-13-01', '2027-00-10', '2027-04-31', '27-01-01', '2027-1-01', '0000-01-01', '']) expect(isDay(s)).toBe(false);
    expect(() => toDayNumber('2027-02-29')).toThrow();
  });

  it('agrees with a naive day-by-day walk from 1999-12-25 to 2101-01-05', () => {
    let y = 1999, m = 12, d = 25;
    let n = toDayNumber('1999-12-25');
    let count = 0;
    while (!(y === 2101 && m === 1 && d === 5)) {
      const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      expect(toDayNumber(s)).toBe(n);
      expect(fromDayNumber(n)).toBe(s);
      d += 1;
      if (d > monthLength(y, m)) { d = 1; m += 1; }
      if (m > 12) { m = 1; y += 1; }
      n += 1;
      count += 1;
    }
    expect(count).toBe(36901); // python3 datetime: (2101-01-05 − 1999-12-25).days
  });

  it('idiv refuses a negative dividend or a non-positive divisor', () => {
    expect(idiv(7, 2)).toBe(3);
    expect(() => idiv(-1, 2)).toThrow();
    expect(() => idiv(1, 0)).toThrow();
  });
});
