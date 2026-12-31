// seed:launch writes only to a database on this machine (D-078). The template's guard (src/core/db/local-guard.ts)
// knows three cloud hosts by name; this one asks the opposite question, so a host nobody listed is refused too. No
// database is opened: only the connection strings are read. The hosts are reserved ones (example.com, 203.0.113.0/24)
// or invented, except one suffix the template's guard names, here in capitals, which that guard lets through.
import { describe, expect, it } from 'vitest';
import { nonLocalDatabase } from '../../scripts/launch/local-db';

const check = (DATABASE_URL: string, rest: Record<string, string | undefined> = {}) => nonLocalDatabase({ DATABASE_URL, ...rest });

describe('nonLocalDatabase', () => {
  it.each([
    'postgresql://u:p@localhost:5432/launchkit_test?connection_limit=10',
    'postgresql://u:p@LOCALHOST/db',
    'postgresql://u@127.0.0.1:5432/db',
    'postgresql://u@[::1]:5432/db',
    'postgresql:///db?host=/var/run/postgresql',
    'postgresql:///db',
    '/var/run/postgresql db',
  ])('accepts a database on this machine: %s', (url) => expect(check(url)).toBeNull());

  it.each([
    'postgresql://u:p@db.example.com:5432/db',
    'postgresql://u:p@203.0.113.7/db',
    'postgresql://u:p@EP-X.NEON.TECH/db',
    'postgresql://u:p@pg.internal/db',
    'postgresql://u:p@localhost.example.com/db',
    'postgresql://localhost:p@db.example.com/db',
    'postgresql://u:p@localhost/db?host=db.example.com', // pg takes the query's host over the URL's
  ])('refuses any other host: %s', (url) => expect(check(url)).toBe('DATABASE_URL'));

  it('checks the system URL as well, and PGHOST when the URL names no host', () => {
    const local = 'postgresql://u@localhost/db';
    expect(check(local, { DATABASE_URL_SYSTEM: 'postgresql://u@db.example.com/db' })).toBe('DATABASE_URL_SYSTEM');
    expect(check(local, { DATABASE_URL_SYSTEM: local })).toBeNull();
    expect(check('postgresql:///db', { PGHOST: 'db.example.com' })).toBe('DATABASE_URL');
    expect(check(local, { PGHOST: 'db.example.com' })).toBeNull();
  });

  it('refuses a string it cannot read, and is not switched off by VERCEL_ENV; ALLOW_CLOUD_DB=1 is the one way past', () => {
    expect(check('postgresql://u:p@[bad/db')).toBe('DATABASE_URL');
    expect(check('postgresql://u:p@db.example.com/db', { VERCEL_ENV: 'development' })).toBe('DATABASE_URL');
    expect(check('postgresql://u:p@db.example.com/db', { ALLOW_CLOUD_DB: '1' })).toBeNull();
  });
});
