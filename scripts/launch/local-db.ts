// The seed's own database check (D-078). `src/core/db/local-guard.ts` (template-owned) refuses three cloud hosts by
// name and stands aside when VERCEL_ENV is set; the demo seed writes an owner with a public TOTP secret, so it asks
// the opposite question: is this database on this machine? Pure, so tests/launch can check it without a database.

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const isLocal = (host: string) => host.startsWith('/') || LOCAL.has(host.toLowerCase());

/** Every host the `pg` driver could take from a connection string, or null when the string cannot be read. */
function hostsOf(url: string, pgHost: string | undefined): string[] | null {
  if (url.startsWith('/')) return []; // a unix socket path
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol === 'socket:') return [];
  const named = [...u.searchParams.getAll('host'), decodeURIComponent(u.hostname)].filter((h) => h !== '');
  return named.length ? named : pgHost ? [pgHost] : [];
}

/** The name of the first variable that points at a database not on this machine (never its value), or null. */
export function nonLocalDatabase(e: Record<string, string | undefined>): 'DATABASE_URL' | 'DATABASE_URL_SYSTEM' | null {
  if (e.ALLOW_CLOUD_DB === '1') return null; // the template's deliberate way past (INV-18)
  for (const key of ['DATABASE_URL', 'DATABASE_URL_SYSTEM'] as const) {
    const url = e[key];
    if (!url) continue;
    const hosts = hostsOf(url, e.PGHOST);
    if (!hosts || !hosts.every(isLocal)) return key;
  }
  return null;
}
