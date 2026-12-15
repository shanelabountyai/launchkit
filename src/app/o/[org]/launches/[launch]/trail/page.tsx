import { requireOrg } from '@/core/authz/guards';
import { launchView } from '../../store';
import { LaunchPage, Refusal, ResultText, guarded, launchParam, person } from '../../ui';
import { EVENT } from '../../words';

export const metadata = { title: 'Audit trail' };

// The audit trail (PHASE-3-PLAN 3.6, PRD 12): every event row, accepted or refused, with seq, the day the engines saw,
// the instant it was recorded, the actor, the type, the result code, the detail codes and the payload.
export default async function Trail({ params }: { params: Promise<{ org: string; launch: string }> }) {
  const ctx = await requireOrg((await params).org);
  const p = await params;
  const r = await guarded(() => launchView(ctx, launchParam(p.launch)));
  if (!r.ok) return <Refusal title="Audit trail" message={r.message} />;
  const v = r.value;
  const ok = v.trail.filter((t) => t.code === 'OK').length;
  return (
    <LaunchPage ctx={ctx} v={v} current="trail" title="Audit trail">
      <p data-out="trail-count">{v.trail.length} {v.trail.length === 1 ? 'event' : 'events'}: {ok} applied, {v.trail.length - ok} refused.</p>
      <div className="lk-scroll">
        <table className="lk-rows">
          <caption>Every attempt is a row, in order. Refused events change nothing. Events are never edited or deleted.</caption>
          <thead><tr><th scope="col">Event</th><th scope="col">Day</th><th scope="col">Recorded at (UTC)</th><th scope="col">By</th><th scope="col">Result</th><th scope="col">Payload</th></tr></thead>
          <tbody>
            {v.trail.map((t) => (
              <tr key={t.seq} data-seq={t.seq} data-code={t.code}>
                <td>#{t.seq} {EVENT[t.type as keyof typeof EVENT] ?? t.type}</td>
                <td data-label="Day"><time>{t.on}</time></td>
                <td data-label="Recorded at (UTC)"><time dateTime={t.at}>{t.at.slice(0, 19).replace('T', ' ')}</time></td>
                <td data-label="By">{person(v, t.actorUserId)}</td>
                <td data-label="Result"><ResultText code={t.code} details={t.details} /></td>
                <td data-label="Payload">
                  <details>
                    <summary>Show payload</summary>
                    <pre className="lk-doc">{JSON.stringify(t.payload, null, 2)}</pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </LaunchPage>
  );
}
