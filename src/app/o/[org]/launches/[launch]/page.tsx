import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { cancelLaunch, closeLaunch, holdLaunch, markLaunched, moveLaunchDate, openDecision, openReadiness, resumeLaunch, submitPlan } from '../actions';
import { EventForm } from '../forms';
import { launchView } from '../store';
import { LaunchPage, Reasons, Refusal, StatusPill, guarded, launchParam, person, wsName } from '../ui';
import { EVENT, bpsText } from '../words';

export const metadata = { title: 'Launch board' };

// The board (PHASE-3-PLAN 3.2): overall readiness, each workstream's status, done share and reasons, the gates with
// their criteria, and the launch actions the engine would not refuse from this viewer now (D-058). Every value is an
// engine's output read through the store.
export default async function Board({ params }: { params: Promise<{ org: string; launch: string }> }) {
  const ctx = await requireOrg((await params).org);
  const p = await params;
  const r = await guarded(() => launchView(ctx, launchParam(p.launch)));
  if (!r.ok) return <Refusal title="Launch" message={r.message} />;
  const v = r.value;
  const base = `/o/${ctx.slug}/launches/${v.launch.id}`;
  const L = { launchId: v.launch.id };
  const bind = <A,>(fn: (slug: string, input: A) => Promise<unknown>) => fn.bind(null, ctx.slug) as (input: unknown) => Promise<unknown>;
  const names = (keys: string[]) => (keys.length ? keys.map((k) => wsName(v, k)).join(', ') : 'none');
  const simple = { submit_plan: submitPlan, open_readiness: openReadiness, open_decision: openDecision, mark_launched: markLaunched, close: closeLaunch, resume: resumeLaunch } as const;

  return (
    <LaunchPage ctx={ctx} v={v} current="" title={v.launch.name}>
      <dl className="lk-facts lk-panel">
        <dt>State</dt><dd><StatusPill status={v.replay.state} /></dd>
        <dt>Launch date</dt><dd><time data-out="launch-date">{v.replay.launch_date}</time></dd>
        <dt>Kind</dt><dd>{v.launch.kind}</dd>
        <dt>Lead</dt><dd>{person(v, v.replay.lead)}</dd>
        <dt>Sponsor</dt><dd>{person(v, v.replay.sponsor)}</dd>
        <dt>Approver</dt><dd>{person(v, v.replay.approver)}</dd>
        <dt>Template</dt><dd>{v.launch.templateKey} version {v.launch.templateVersion} · rules version {v.launch.rulesVersion} · policy version {v.launch.policyVersion}</dd>
        <dt>Your launch roles</dt><dd data-out="roles">{v.viewer.roles.length ? v.viewer.roles.join(', ') : 'none (you can read the board)'}</dd>
      </dl>

      <h2>Readiness</h2>
      <p className="lk-head">
        <span>Overall: <span data-out="overall"><StatusPill status={v.board.overall} /></span></span>
        <span>Not ready: {names(v.board.not_ready)}</span>
        <span>At risk: {names(v.board.at_risk)}</span>
      </p>
      <div className="lk-scroll">
        <table className="lk-rows">
          <caption>Workstreams in template order. Done share is tasks done out of the workstream&rsquo;s tasks. Severities come from the rules version this launch pinned.</caption>
          <thead><tr><th scope="col">Workstream</th><th scope="col">Status</th><th scope="col">Done</th><th scope="col">Reasons</th></tr></thead>
          <tbody>
            {v.board.workstreams.map((w) => (
              <tr key={w.key} data-ws={w.key}>
                <td><Link href={`${base}/w/${w.key}`}>{wsName(v, w.key)}</Link></td>
                <td data-label="Status"><StatusPill status={w.status} /></td>
                <td data-label="Done" data-bps={w.done_bps ?? ''}>{bpsText(w.done_bps)}</td>
                <td data-label="Reasons"><Reasons reasons={w.reasons} severity={v.severity} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Gates</h2>
      <div className="lk-scroll">
        <table className="lk-rows">
          <caption>A gate falls on the launch date minus its offset. A gate after today is upcoming; its criteria are met or pending.</caption>
          <thead><tr><th scope="col">Gate</th><th scope="col">Date</th><th scope="col">Status</th><th scope="col">Criteria</th></tr></thead>
          <tbody>
            {v.gates.map((g) => (
              <tr key={g.key} data-gate={g.key}>
                <td>{g.label}</td>
                <td data-label="Date"><time>{g.date}</time></td>
                <td data-label="Status"><StatusPill status={g.status} /></td>
                <td data-label="Criteria">
                  <ul className="lk-reasons">
                    {g.criteria.map((c) => (
                      <li key={c.id}>{c.id}: <StatusPill status={c.status} />{c.attributed.length > 0 && <> · attributed to {names(c.attributed)}</>}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Launch actions</h2>
      {v.viewer.events.length === 0 ? (
        <p>No launch action is open to you in this state. Workstream owners update their tasks on each workstream&rsquo;s page.</p>
      ) : (
        <div className="lk-actions">
          {v.viewer.events.map((e) => {
            if (e in simple) {
              const fn = simple[e as keyof typeof simple];
              return (
                <EventForm key={e} action={bind(fn)} label={EVENT[e]}>
                  <input type="hidden" name="launchId" value={L.launchId} />
                  <button type="submit" className="lk-primary">{EVENT[e]}</button>
                </EventForm>
              );
            }
            if (e === 'move_launch_date') {
              return (
                <EventForm key={e} action={bind(moveLaunchDate)} label={EVENT[e]}>
                  <input type="hidden" name="launchId" value={L.launchId} />
                  <p><label>New launch date <input type="date" name="newDate" required /></label></p>
                  <button type="submit">{EVENT[e]}</button>
                </EventForm>
              );
            }
            if (e === 'hold' || e === 'cancel') {
              return (
                <EventForm key={e} action={bind(e === 'hold' ? holdLaunch : cancelLaunch)} label={EVENT[e]}>
                  <input type="hidden" name="launchId" value={L.launchId} />
                  <label>Reason for {e === 'hold' ? 'the hold' : 'cancelling'} <textarea name="reason" required maxLength={2000} /></label>
                  <button type="submit" className={e === 'cancel' ? 'lk-danger' : undefined}>{EVENT[e]}</button>
                </EventForm>
              );
            }
            if (e === 'set_raci') return <p key={e} className="lk-panel">Set the RACI on each workstream&rsquo;s page (follow a workstream&rsquo;s name above).</p>;
            if (e === 'decide') return <p key={e} className="lk-panel"><Link href={`${base}/meeting`}>Record the decision at the meeting</Link>.</p>;
            return null;
          })}
        </div>
      )}
      <p className="lk-note">These are the actions the lifecycle engine would not refuse for your launch role in this state. Preconditions (such as votes or the launch date) are checked when you submit, and a refusal is shown with its codes.</p>
    </LaunchPage>
  );
}
