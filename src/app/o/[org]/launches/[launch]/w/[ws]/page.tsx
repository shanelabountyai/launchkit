import { notFound } from 'next/navigation';
import { requireOrg } from '@/core/authz/guards';
import { setRaci, updateTask } from '../../../actions';
import { EventForm } from '../../../forms';
import { launchView } from '../../../store';
import { LaunchPage, Reasons, Refusal, StatusPill, guarded, launchParam, person, wsName } from '../../../ui';
import { EVENT, RACI_ROLE, TASK } from '../../../words';

export const metadata = { title: 'Workstream' };

// A workstream (PHASE-3-PLAN 3.3): its readiness and reasons, its tasks with status, due date, remaining days and
// notes, its RACI, the task update form for its owners and the lead, the RACI form for the lead, and the assist draft
// when the org has turned it on (decision 4 (a)). Due and ready-on days come from the schedule engine as of today.
export default async function Workstream({ params }: { params: Promise<{ org: string; launch: string; ws: string }> }) {
  const ctx = await requireOrg((await params).org);
  const p = await params;
  const r = await guarded(() => launchView(ctx, launchParam(p.launch), { assistFor: p.ws }));
  if (!r.ok) return <Refusal title="Workstream" message={r.message} />;
  const v = r.value;
  const ws = v.board.workstreams.find((w) => w.key === p.ws);
  if (!ws) notFound();
  const tasks = v.template.order.filter((k) => v.template.byKey.get(k)!.workstream === ws.key);
  const sched = new Map(v.schedule.tasks.map((t) => [t.key, t]));
  const raci = v.replay.raci[ws.key]!;
  const L = v.launch.id;
  const mayUpdate = v.viewer.update.includes(ws.key);
  const mayRaci = v.viewer.events.includes('set_raci');

  return (
    <LaunchPage ctx={ctx} v={v} current="" title={wsName(v, ws.key)}>
      <p className="lk-head">
        <span>Status: <span data-out="ws-status"><StatusPill status={ws.status} /></span></span>
      </p>
      <Reasons reasons={ws.reasons} severity={v.severity} />

      <h2>Tasks</h2>
      <div className="lk-scroll">
        <table className="lk-rows">
          <caption>In dependency order. A task is due on the launch date minus its due offset. Ready on is the first day its output is available.</caption>
          <thead><tr><th scope="col">Task</th><th scope="col">Status</th><th scope="col">Due</th><th scope="col">Ready on</th><th scope="col">Done on or days left</th><th scope="col">Notes</th></tr></thead>
          <tbody>
            {tasks.map((k) => {
              const t = v.template.byKey.get(k)!;
              const s = v.replay.tasks[k]!;
              const sc = sched.get(k)!;
              return (
                <tr key={k} data-task={k}>
                  <td>{t.title} <span className="lk-muted">({k})</span>{t.critical && <> <span className="lk-chip">critical</span></>}{t.depends_on.length > 0 && <span className="lk-muted"> · after {t.depends_on.join(', ')}</span>}</td>
                  <td data-label="Status"><StatusPill status={s.status} /></td>
                  <td data-label="Due"><time>{sc.due}</time></td>
                  <td data-label="Ready on"><time>{sc.ready_on}</time></td>
                  <td data-label="Done on or days left">{s.done_on ? <>done <time>{s.done_on}</time></> : s.remaining_days !== undefined ? `${s.remaining_days} days left` : `${t.duration_days} days (planned)`}</td>
                  <td data-label="Notes">{s.notes.length ? <ul className="lk-list">{s.notes.map((n, i) => <li key={i}>{n}</li>)}</ul> : <span className="lk-muted">none</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {mayUpdate && (
        <>
          <h2>Update a task</h2>
          <EventForm action={updateTask.bind(null, ctx.slug)} label={EVENT.update_task}>
            <input type="hidden" name="launchId" value={L} />
            <p><label>Task <select name="task" required>{tasks.map((k) => <option key={k} value={k}>{v.template.byKey.get(k)!.title} ({k})</option>)}</select></label></p>
            <p>
              <label>Status{' '}
                <select name="status" defaultValue="">
                  <option value="">No change</option>
                  {(Object.keys(TASK) as (keyof typeof TASK)[]).map((s) => <option key={s} value={s}>{TASK[s]}</option>)}
                </select>
              </label>
            </p>
            <p><label>Days left <input name="remainingDays" inputMode="numeric" pattern="[0-9]*" className="lk-short" /></label></p>
            <label>Note <textarea name="note" maxLength={500} /></label>
            <button type="submit" className="lk-primary">Update task</button>
          </EventForm>
        </>
      )}

      <h2>RACI</h2>
      <div className="lk-scroll">
        <table className="lk-rows">
          <caption>Exactly one Accountable is expected. The Accountable votes at the go/no-go meeting; Accountable and Responsible people update tasks.</caption>
          <thead><tr><th scope="col">Role</th><th scope="col">People</th></tr></thead>
          <tbody>
            {(['R', 'A', 'C', 'I'] as const).map((role) => (
              <tr key={role} data-raci={role}>
                <td>{RACI_ROLE[role]}</td>
                <td data-label="People">{raci[role].length ? raci[role].map((id) => person(v, id)).join(', ') : <span className="lk-muted">nobody</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mayRaci && (
        <EventForm action={setRaci.bind(null, ctx.slug)} arrays={['people']} label={EVENT.set_raci}>
          <input type="hidden" name="launchId" value={L} />
          <input type="hidden" name="workstream" value={ws.key} />
          <p>
            <label>Role{' '}
              <select name="role" defaultValue="A">
                {(['R', 'A', 'C', 'I'] as const).map((role) => <option key={role} value={role}>{RACI_ROLE[role]}</option>)}
              </select>
            </label>
          </p>
          <fieldset>
            <legend>People in that role (replaces the list; Accountable holds at most one)</legend>
            {v.members.map((m) => <label key={m.id} className="lk-check"><input type="checkbox" name="people[]" value={m.id} />{m.label}</label>)}
          </fieldset>
          <button type="submit" className="lk-primary">Set RACI</button>
        </EventForm>
      )}

      {v.assist?.enabled && (
        <section aria-labelledby="draft-h">
          <h2 id="draft-h">Status draft</h2>
          <div className="lk-fake">
            <p><strong>{v.assist.draft.source === 'fake_model' ? 'Draft from a fake model (fixture)' : 'Template summary'}</strong>{v.assist.draft.rejected && <span className="lk-muted"> · the fake model&rsquo;s response was not used ({v.assist.draft.rejected})</span>}</p>
            <p className="lk-brief" data-out="draft">{v.assist.draft.text}</p>
            <p className="lk-note">The assist only drafts text for a person to read or copy. It sets no status, vote, decision or date.</p>
          </div>
        </section>
      )}
    </LaunchPage>
  );
}
