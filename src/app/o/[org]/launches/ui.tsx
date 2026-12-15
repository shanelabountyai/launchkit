import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { OrgCtx } from '@/core/authz/guards';
import { Refused } from '@/core/errors';
import type { launchView } from './store';
import { REASON, SEVERITY, STATE, STATUS, TASK, detailLine, resultLine, words } from './words';

// Shared pieces of the launch pages (docs/launchkit/DESIGN-BRIEF.md). Display only: every status, date, float and
// check comes from the store and the engines; nothing here computes one (CLAUDE.md non-negotiable 3).

export type View = Awaited<ReturnType<typeof launchView>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A launch id from the URL; anything that is not a uuid is notFound(), as a missing launch is. */
export function launchParam(id: string): string {
  if (!UUID.test(id)) notFound();
  return id;
}

/** Runs a store read; a Refused (the scorekeeper role, a member without org.update) becomes a message, not an error page. */
export async function guarded<T>(read: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; message: string }> {
  try {
    return { ok: true, value: await read() };
  } catch (e) {
    if (e instanceof Refused) return { ok: false, message: e.message };
    throw e;
  }
}

export const Refusal = ({ title, message }: { title: string; message: string }) => (
  <main>
    <h1>{title}</h1>
    <p role="alert">{message}</p>
  </main>
);

// The glyph and colour add to the word; neither replaces it (brief 5.1).
const GLYPH: Record<string, string> = {
  ready: '●', at_risk: '◐', not_ready: '▲', met: '●', met_late: '◐', unmet: '▲', upcoming: '○', pending: '○',
  done: '✓', in_progress: '◐', blocked: '▲', not_started: '○',
};
const LABEL: Record<string, string> = { ...STATE, ...TASK, ...STATUS };

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`lk-pill lk-s-${status}`} data-status={status}>
      <span aria-hidden="true">{GLYPH[status] ?? '–'} </span>
      {label ?? LABEL[status] ?? words(status)}
    </span>
  );
}

/** A readiness reason in words, its severity in words, then its items (brief 4, "Reasons"). */
export function Reasons({ reasons, severity }: { reasons: View['board']['workstreams'][number]['reasons']; severity: View['severity'] }) {
  if (!reasons.length) return <span className="lk-muted">No reason applies.</span>;
  return (
    <ul className="lk-reasons">
      {reasons.map((r) => (
        <li key={r.code} data-reason={r.code}>
          {REASON[r.code]} <span className="lk-sev">({SEVERITY[severity[r.code]]})</span>
          {r.items.length > 0 && <>: {r.items.join(', ')}</>}
        </li>
      ))}
    </ul>
  );
}

/** An event's result code and its detail codes, in words with the codes beside them. */
export function ResultText({ code, details }: { code: string; details: unknown }) {
  const list = Array.isArray(details) ? (details as { code: string; items: string[] }[]) : [];
  return (
    <>
      <span className={code === 'OK' ? 'lk-s-OK' : 'lk-s-refused'} data-code={code}>{resultLine(code)}</span>
      {list.length > 0 && (
        <ul className="lk-reasons">
          {list.map((d) => <li key={d.code}>{detailLine(d)}</li>)}
        </ul>
      )}
    </>
  );
}

/** A person's name, or the email when no name is set; a user who has left the org is named as such. */
export const person = (v: Pick<View, 'people'>, id: string | null | undefined) => (id ? (v.people[id] ?? 'a former member') : '—');
export const wsName = (v: Pick<View, 'template'>, key: string) => v.template.workstreams.find((w) => w.key === key)?.name ?? key;

const TABS = [
  ['', 'Board'],
  ['schedule', 'Schedule'],
  ['meeting', 'Meeting'],
  ['trail', 'Trail'],
] as const;
export type Tab = (typeof TABS)[number][0];

/** The page frame: the way back, h1, the launch tabs, and the as-of line (brief 4). */
export function LaunchPage({ ctx, v, current, title, children }: { ctx: OrgCtx; v: View; current: Tab; title: string; children: React.ReactNode }) {
  const base = `/o/${ctx.slug}/launches/${v.launch.id}`;
  const illustrative = (v.template as { illustrative?: boolean }).illustrative === true;
  return (
    <main>
      <p className="lk-note"><Link href={`/o/${ctx.slug}/launches`}>All launches</Link> · {v.launch.name}</p>
      <h1>{title}</h1>
      <nav aria-label="Launch" className="lk-tabs">
        {TABS.map(([path, label]) => (
          <Link key={path} href={path ? `${base}/${path}` : base} aria-current={path === current ? 'page' : undefined}>{label}</Link>
        ))}
        <span className="lk-chip lk-role">state: {STATE[v.replay.state]}</span>
      </nav>
      {v.pinned ? (
        <p className="lk-pinned">Viewing as of <time data-launch-today={v.today}>{v.today}</time> (pinned in configuration)</p>
      ) : (
        <p className="lk-note">As of <time data-launch-today={v.today}>{v.today}</time> · calendar days</p>
      )}
      {!v.consistent && (
        <p role="alert">A stored result code differs from the replay. A pinned document may have changed; the trail shows the stored codes.</p>
      )}
      {children}
      {illustrative && <p className="lk-note">The template and rules in use are illustrative examples, not recommendations. Synthetic data only.</p>}
    </main>
  );
}
