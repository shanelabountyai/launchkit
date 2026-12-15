import { requireOrg } from '@/core/authz/guards';
import type { Schedule } from '@/lib/launch';
import { launchSlip, launchView } from '../../store';
import { LaunchPage, Refusal, guarded, launchParam } from '../../ui';

export const metadata = { title: 'Schedule' };

const days = (n: number) => `${n} ${n === 1 || n === -1 ? 'day' : 'days'}`;
const signed = (n: number) => (n > 0 ? `+${days(n)}` : days(n));

/** The query string → one slip change (PRD 9.2). Numbers only when they are whole digits; the engine judges the rest. */
function changeFrom(q: Record<string, string | string[] | undefined>): unknown {
  const one = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : undefined);
  const kind = one('kind');
  if (kind === 'duration') return { kind, task: one('task'), days: /^\d{1,6}$/.test(one('days') ?? '') ? Number(one('days')) : one('days') };
  if (kind === 'start_no_earlier') return { kind, task: one('task'), date: one('date') };
  if (kind === 'launch_date') return { kind, date: one('date') };
  return { kind };
}

function Summary({ s, label }: { s: Schedule; label: string }) {
  return (
    <dl className="lk-facts lk-panel" data-summary={label}>
      <dt>Launch date</dt><dd><time>{s.launch_date}</time></dd>
      <dt>Earliest launch</dt><dd><time data-out="earliest">{s.earliest_launch}</time></dd>
      <dt>Slack</dt><dd data-out="slack">{days(s.slack_days)}</dd>
      <dt>Launch must move</dt><dd data-out="must-move">{s.launch_must_move_days === 0 ? 'no' : days(s.launch_must_move_days)}</dd>
      <dt>Critical path</dt><dd data-out="critical">{s.critical_path.length ? s.critical_path.join(' → ') : 'none (every task is done)'}</dd>
      <dt>Late</dt><dd data-out="late">{s.late.length ? s.late.map((x) => `${x.task} ${days(x.late_days)} late`).join(', ') : 'none'}</dd>
    </dl>
  );
}

// The schedule (PHASE-3-PLAN 3.4): the as-of schedule with floats, the critical path and the late list, the plan from
// the plan start, and the slip simulator, which writes nothing. A GET form, so a slip is a link that can be shared.
export default async function SchedulePage({ params, searchParams }: { params: Promise<{ org: string; launch: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireOrg((await params).org);
  const p = await params;
  const q = await searchParams;
  const r = await guarded(() => launchView(ctx, launchParam(p.launch)));
  if (!r.ok) return <Refusal title="Schedule" message={r.message} />;
  const v = r.value;
  const slip = q.kind ? await guarded(() => launchSlip(ctx, v.launch.id, changeFrom(q))) : null;
  const notDone = v.schedule.tasks.filter((t) => !t.done).map((t) => t.key);
  const one = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : '');

  return (
    <LaunchPage ctx={ctx} v={v} current="schedule" title="Schedule">
      <p>Whole calendar days, finish-to-start, no resource limits (PRD 9.1). A done task is ready the day after it was done; a task not done takes its days left if set, else its planned duration.</p>
      <h2>As of today</h2>
      <Summary s={v.schedule} label="Schedule as of today" />
      <div className="lk-scroll">
        <table className="lk-rows">
          <caption>Tasks in dependency order. Float is how many days a task can slip before the launch date moves.</caption>
          <thead><tr><th scope="col">Task</th><th scope="col">Start</th><th scope="col">Ready on</th><th scope="col">Due</th><th scope="col" className="lk-num">Float</th><th scope="col">On the critical path</th></tr></thead>
          <tbody>
            {v.schedule.tasks.map((t) => (
              <tr key={t.key} data-task={t.key}>
                <td>{t.key}{t.done && <span className="lk-muted"> (done)</span>}</td>
                <td data-label="Start">{t.start ? <time>{t.start}</time> : '—'}</td>
                <td data-label="Ready on"><time>{t.ready_on}</time></td>
                <td data-label="Due"><time>{t.due}</time></td>
                <td data-label="Float" className="lk-num">{t.float_days === null ? '—' : days(t.float_days)}</td>
                <td data-label="On the critical path">{t.on_critical_path ? 'yes' : 'no'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Plan from the plan start</h2>
      <p>Every task counted as not done, from the plan start <time>{v.launch.planStart}</time>, at its planned duration.</p>
      <Summary s={v.plan} label="Plan from the plan start" />

      <h2 id="slip">Slip simulator</h2>
      <p>Try one change on the schedule as of today and see what moves. Nothing is saved, and the result is the engine&rsquo;s arithmetic on the plan, not a forecast.</p>
      <form method="get" action="#slip" className="lk-panel" aria-label="Slip simulator">
        <p>
          <label>Change{' '}
            <select name="kind" defaultValue={one('kind') || 'duration'}>
              <option value="duration">A task takes this many days</option>
              <option value="start_no_earlier">A task cannot start before a date</option>
              <option value="launch_date">The launch date moves to a date</option>
            </select>
          </label>
        </p>
        <p>
          <label>Task{' '}
            <select name="task" defaultValue={one('task') || notDone[0]}>
              {notDone.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
        </p>
        <p><label>Days <input name="days" inputMode="numeric" pattern="[0-9]*" className="lk-short" defaultValue={one('days')} /></label></p>
        <p><label>Date <input name="date" type="date" defaultValue={one('date')} /></label></p>
        <button type="submit" className="lk-primary">Simulate</button>
      </form>

      {slip && !slip.ok && <p role="alert">{slip.message}</p>}
      {slip?.ok && (
        <section aria-labelledby="slip-h" data-out="slip">
          <h3 id="slip-h">After the change</h3>
          <p className="lk-panel" data-out="slip-must-move">
            {slip.value.launch_must_move_days === 0
              ? 'The launch date holds: the launch does not need to move.'
              : `Launch must move ${days(slip.value.launch_must_move_days)}.`}{' '}
            Earliest launch <time>{slip.value.earliest_launch}</time> (was <time>{slip.value.before.earliest_launch}</time>); slack {days(slip.value.slack_days)} (was {days(slip.value.before.slack_days)}).
          </p>
          <div className="lk-scroll">
            <table className="lk-rows" data-out="moved">
              <caption>{slip.value.moved.length === 1 ? '1 task moved' : `${slip.value.moved.length} tasks moved`}, in dependency order: the day each is ready on, before and after.</caption>
              <thead><tr><th scope="col">Task</th><th scope="col">From</th><th scope="col">To</th><th scope="col" className="lk-num">Change</th></tr></thead>
              <tbody>
                {slip.value.moved.length === 0 && <tr><td colSpan={4}>No task&rsquo;s ready-on day changed.</td></tr>}
                {slip.value.moved.map((m) => (
                  <tr key={m.task} data-moved={m.task}>
                    <td>{m.task}</td>
                    <td data-label="From"><time>{m.from}</time></td>
                    <td data-label="To"><time>{m.to}</time></td>
                    <td data-label="Change" className="lk-num">{signed(m.delta_days)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {slip.value.gates_moved.length > 0 && (
            <p>Gates moved: {slip.value.gates_moved.map((g) => `${g.gate} ${g.from} → ${g.to}`).join(', ')}.</p>
          )}
          <Summary s={slip.value} label="Schedule after the change" />
        </section>
      )}
    </LaunchPage>
  );
}
