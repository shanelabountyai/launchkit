import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { castVote, decide, meetCondition } from '../../actions';
import { EventForm } from '../../forms';
import { launchView } from '../../store';
import { LaunchPage, Refusal, ResultText, StatusPill, guarded, launchParam, person, wsName } from '../../ui';
import { EVENT, OUTCOME, VOTE } from '../../words';

export const metadata = { title: 'Go/no-go meeting' };

const CONDITION_ROWS = [0, 1, 2];

// The go/no-go meeting (PHASE-3-PLAN 3.5): the votes that stand, the vote form for each workstream's Accountable, the
// decision form for the approver, the decision record with its conditions, and every refused decision with its codes.
// The decision checks are the engine's (PRD 11); the form only collects the decision.
export default async function Meeting({ params }: { params: Promise<{ org: string; launch: string }> }) {
  const ctx = await requireOrg((await params).org);
  const p = await params;
  const r = await guarded(() => launchView(ctx, launchParam(p.launch)));
  if (!r.ok) return <Refusal title="Go/no-go meeting" message={r.message} />;
  const v = r.value;
  const base = `/o/${ctx.slug}/launches/${v.launch.id}`;
  const L = v.launch.id;
  const votes = v.meeting.votes ?? {};
  const d = v.meeting.decision;
  const refusedDecisions = v.trail.filter((t) => t.type === 'decide' && t.code !== 'OK');

  return (
    <LaunchPage ctx={ctx} v={v} current="meeting" title="Go/no-go meeting">
      {v.meeting.open ? (
        <p data-out="meeting">The meeting is open. Each workstream&rsquo;s Accountable votes; the latest vote from a workstream counts. Then the approver decides.</p>
      ) : (
        <p data-out="meeting">No meeting is open. {v.viewer.events.includes('open_decision') ? <Link href={base}>Open it from the board.</Link> : 'The lead opens it from the board while the launch is in readiness.'}</p>
      )}

      {v.meeting.open && (
        <>
          <h2>Votes</h2>
          <div className="lk-scroll">
            <table className="lk-rows">
              <caption>Workstreams in template order, with the vote that stands in this meeting.</caption>
              <thead><tr><th scope="col">Workstream</th><th scope="col">Accountable</th><th scope="col">Vote</th><th scope="col">Reason</th></tr></thead>
              <tbody>
                {v.template.wsOrder.map((w) => (
                  <tr key={w} data-vote={w}>
                    <td>{wsName(v, w)}</td>
                    <td data-label="Accountable">{person(v, v.replay.raci[w]?.A[0])}</td>
                    <td data-label="Vote">{votes[w] ? <StatusPill status={votes[w].vote} label={VOTE[votes[w].vote]} /> : <span className="lk-muted">no vote yet</span>}</td>
                    <td data-label="Reason">{votes[w]?.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {v.viewer.vote.length > 0 && (
        <>
          <h2>Cast a vote</h2>
          <EventForm action={castVote.bind(null, ctx.slug)} label={EVENT.vote}>
            <input type="hidden" name="launchId" value={L} />
            <p><label>Workstream <select name="workstream">{v.viewer.vote.map((w) => <option key={w} value={w}>{wsName(v, w)}</option>)}</select></label></p>
            <fieldset>
              <legend>Vote</legend>
              {(Object.keys(VOTE) as (keyof typeof VOTE)[]).map((x) => <label key={x} className="lk-check"><input type="radio" name="vote" value={x} required />{VOTE[x]}</label>)}
            </fieldset>
            <label>Reason (needed for anything but go) <textarea name="reason" maxLength={2000} /></label>
            <button type="submit" className="lk-primary">Cast vote</button>
          </EventForm>
        </>
      )}

      {v.viewer.events.includes('decide') && (
        <>
          <h2>Decide</h2>
          <p>Readiness now: <StatusPill status={v.board.overall} />. A go while not ready needs an override reason; a no-go or hold needs a reason; conditions go with a conditional go.</p>
          <EventForm action={decide.bind(null, ctx.slug)} label={EVENT.decide}>
            <input type="hidden" name="launchId" value={L} />
            <fieldset>
              <legend>Outcome</legend>
              {(Object.keys(OUTCOME) as (keyof typeof OUTCOME)[]).map((x) => <label key={x} className="lk-check"><input type="radio" name="outcome" value={x} required />{OUTCOME[x]}</label>)}
            </fieldset>
            <label>Reason <textarea name="reason" maxLength={2000} /></label>
            <label>Override reason (only when readiness is not ready) <textarea name="overrideReason" maxLength={2000} /></label>
            <p><label>New launch date (no-go only) <input type="date" name="newLaunchDate" /></label></p>
            {CONDITION_ROWS.map((i) => (
              <fieldset key={i} className="lk-cond">
                <legend>Condition {i + 1} (conditional go only)</legend>
                <p><label>Id <input name={`conditions.${i}.id`} maxLength={100} className="lk-short" /></label></p>
                <p><label>Text <input name={`conditions.${i}.text`} maxLength={1000} /></label></p>
                <p>
                  <label>Owner{' '}
                    <select name={`conditions.${i}.owner`} defaultValue="">
                      <option value="">Nobody</option>
                      {v.members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select>
                  </label>
                </p>
                <p><label>Due <input type="date" name={`conditions.${i}.due`} /></label></p>
              </fieldset>
            ))}
            <button type="submit" className="lk-primary">Record decision</button>
          </EventForm>
        </>
      )}

      <h2>Decision</h2>
      {!d ? (
        <p>No decision has been recorded.</p>
      ) : (
        <div className="lk-panel" data-out="decision">
          <dl className="lk-facts">
            <dt>Outcome</dt><dd><StatusPill status={d.outcome} label={OUTCOME[d.outcome]} />{d.voided && <> · voided (the launch must pass a new meeting)</>}</dd>
            <dt>Decided on</dt><dd><time>{d.on}</time></dd>
            <dt>Readiness then</dt><dd><StatusPill status={d.readiness} /></dd>
            <dt>Reason</dt><dd>{d.reason ?? '—'}</dd>
            <dt>Override reason</dt><dd>{d.override_reason ?? '—'}</dd>
            <dt>Votes that stood</dt><dd>{Object.keys(d.votes).length ? Object.entries(d.votes).map(([w, x]) => `${wsName(v, w)}: ${VOTE[x.vote]}`).join(', ') : 'none'}</dd>
          </dl>
          {d.conditions.length > 0 && (
            <div className="lk-scroll">
              <table className="lk-rows">
                <caption>Conditions. The launch cannot be closed while one is open.</caption>
                <thead><tr><th scope="col">Condition</th><th scope="col">Owner</th><th scope="col">Due</th><th scope="col">Met</th></tr></thead>
                <tbody>
                  {d.conditions.map((c) => (
                    <tr key={c.id} data-condition={c.id}>
                      <td>{c.id}: {c.text}</td>
                      <td data-label="Owner">{person(v, c.owner)}</td>
                      <td data-label="Due"><time>{c.due}</time></td>
                      <td data-label="Met">
                        {c.met_on ? <StatusPill status="met" label={`met on ${c.met_on}`} /> : v.viewer.meet.includes(c.id) ? (
                          <EventForm action={meetCondition.bind(null, ctx.slug)} label={`Meet condition ${c.id}`}>
                            <input type="hidden" name="launchId" value={L} />
                            <input type="hidden" name="condition" value={c.id} />
                            <button type="submit">Mark {c.id} met</button>
                          </EventForm>
                        ) : <StatusPill status="pending" label="open" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <h2>Refused decisions</h2>
      {refusedDecisions.length === 0 ? (
        <p>None.</p>
      ) : (
        <div className="lk-scroll">
          <table className="lk-rows" data-out="refused">
            <caption>Every refused decision stays in the trail with its codes. A refused event changes nothing.</caption>
            <thead><tr><th scope="col">Event</th><th scope="col">Day</th><th scope="col">Result</th></tr></thead>
            <tbody>
              {refusedDecisions.map((t) => (
                <tr key={t.seq} data-seq={t.seq}>
                  <td>#{t.seq} {OUTCOME[(t.payload as { outcome?: string } | null)?.outcome as keyof typeof OUTCOME] ?? 'Decision'} by {person(v, t.actorUserId)}</td>
                  <td data-label="Day"><time>{t.on}</time></td>
                  <td data-label="Result"><ResultText code={t.code} details={t.details} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </LaunchPage>
  );
}
