import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { launchList } from './store';
import { Refusal, StatusPill, guarded } from './ui';

export const metadata = { title: 'Launches' };

// The launch list (PHASE-3-PLAN 3.1). Each launch's state is replayed from its log by the store.
export default async function Launches({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const r = await guarded(() => launchList(ctx));
  if (!r.ok) return <Refusal title="Launches" message={r.message} />;
  const base = `/o/${ctx.slug}/launches`;
  return (
    <main>
      <h1>Launches</h1>
      <p className="lk-index">
        {can(ctx.role, 'org.update') && <><Link href={`${base}/new`}>New launch</Link> · </>}
        <Link href={`${base}/settings`}>Templates and configuration</Link>
      </p>
      {r.value.length === 0 ? (
        <p>No launches yet.{can(ctx.role, 'org.update') ? ' Create one from a template.' : ' An owner or admin creates them.'}</p>
      ) : (
        <div className="lk-scroll">
          <table className="lk-rows">
            <caption>Newest first. State is replayed from each launch&rsquo;s event log every time this page is read.</caption>
            <thead><tr><th scope="col">Launch</th><th scope="col">Kind</th><th scope="col">State</th><th scope="col">Launch date</th></tr></thead>
            <tbody>
              {r.value.map((l) => (
                <tr key={l.id} data-launch={l.name}>
                  <td><Link href={`${base}/${l.id}`}>{l.name}</Link></td>
                  <td data-label="Kind">{l.kind}</td>
                  <td data-label="State"><StatusPill status={l.state} /></td>
                  <td data-label="Launch date"><time>{l.launch_date ?? '—'}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="lk-note">Synthetic data only. launchkit is a portfolio build and is not deployed.</p>
    </main>
  );
}
