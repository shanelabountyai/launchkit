// Integer helpers. The only division in src/lib/launch/ lives in idiv (launch:lint enforces it).

/** Floor division, defined only for a non-negative integer dividend and a positive integer divisor. */
export function idiv(a: number, b: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b <= 0) {
    throw new RangeError(`idiv(${a}, ${b}): needs a non-negative integer and a positive integer`);
  }
  return Math.floor(a / b);
}

/** Order two strings by code unit (equal to code point order for the ASCII keys used here). */
export function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sorted copy with duplicates removed. */
export function uniqSorted(xs: Iterable<string>): string[] {
  return [...new Set(xs)].sort(cmp);
}
