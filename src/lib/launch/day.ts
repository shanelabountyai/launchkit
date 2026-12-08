// Calendar days as integers (PRD section 8.1). A day is `YYYY-MM-DD`; a day number counts days since 1970-01-01 on
// the proleptic Gregorian calendar (H. Hinnant's days_from_civil, restricted to years 1 to 9999 so every intermediate
// value is non-negative and idiv applies).
import { z } from 'zod';
import { idiv } from './num';

const RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function monthLength(y: number, m: number): number {
  if (m === 2) return isLeap(y) ? 29 : 28;
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
}

export function isDay(s: string): boolean {
  const m = RE.exec(s);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return y >= 1 && mo >= 1 && mo <= 12 && d >= 1 && d <= monthLength(y, mo);
}

export const Day = z.string().refine(isDay, { message: 'expected a valid YYYY-MM-DD day' });

export function toDayNumber(s: string): number {
  if (!isDay(s)) throw new RangeError(`not a valid day: ${s}`);
  const m = RE.exec(s)!;
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const y = Number(m[1]) - (mo <= 2 ? 1 : 0);
  const era = idiv(y, 400);
  const yoe = y - era * 400;
  const doy = idiv(153 * (mo > 2 ? mo - 3 : mo + 9) + 2, 5) + d - 1;
  const doe = yoe * 365 + idiv(yoe, 4) - idiv(yoe, 100) + doy;
  return era * 146097 + doe - 719468;
}

export function fromDayNumber(n: number): string {
  if (!Number.isSafeInteger(n)) throw new RangeError(`not an integer day number: ${n}`);
  const z0 = n + 719468;
  const era = idiv(z0, 146097);
  const doe = z0 - era * 146097;
  const yoe = idiv(doe - idiv(doe, 1460) + idiv(doe, 36524) - idiv(doe, 146096), 365);
  const doy = doe - (365 * yoe + idiv(yoe, 4) - idiv(yoe, 100));
  const mp = idiv(5 * doy + 2, 153);
  const d = doy - idiv(153 * mp + 2, 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  if (y < 1 || y > 9999) throw new RangeError(`day number ${n} is outside years 1 to 9999`);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDays(s: string, n: number): string {
  return fromDayNumber(toDayNumber(s) + n);
}

/** b − a in days. */
export function diffDays(a: string, b: string): number {
  return toDayNumber(b) - toDayNumber(a);
}
