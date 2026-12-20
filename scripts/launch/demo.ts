// The Phase 4 demo, through the engines (PHASE-4-PLAN 4.2, 4.3). Shared by `npm run launch:demo` and
// tests/launch/demo-seed.test.ts. It replays each demo launch's events from fixtures/demo/launches.json on the pinned
// day and compares the result with the values derived by hand in fixtures/demo/DERIVATION.md (`expect`). No database:
// `npm run seed:launch` writes the same events through the store, and tests/integration/launch-seed.test.ts reads them
// back. Every number in docs/DEMO.md is printed by this command.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  canonical, evaluateGates, loadTemplate, readiness, replay, schedule, simulateSlip,
  type LoadedTemplate, type Replay, type Schedule,
} from '../../src/lib/launch/index';
import { bpsText } from '../../src/app/o/[org]/launches/words';

const ROOT = join(import.meta.dirname, '..', '..');
const json = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

export type DemoEvent = { seq: number; on: string; actor: string; type: string; payload: Record<string, unknown> };
export type DemoLaunch = { key: string; template: string; events: DemoEvent[]; expect: Record<string, unknown> };
export type DemoPerson = { id: string; name: string; email: string; role: 'owner' | 'admin' | 'member'; persona: string };
export type Demo = { today: string; org: { slug: string; name: string }; people: DemoPerson[]; launches: DemoLaunch[] };

export const demo: Demo = json('fixtures/demo/launches.json');
export const config = { rules: json('config/launchkit/readiness-rules.json'), policy: json('config/launchkit/decision-policy.json') };
export const templates: Record<string, LoadedTemplate> = {
  'product-launch': loadTemplate(json('config/launchkit/templates/product-launch.v1.json')),
  'mini-launch': loadTemplate(json('config/launchkit/templates/mini-launch.v1.json')),
};

/** The engines' snapshot of a replayed launch, as the store builds it (store.ts `snapshotOf`): plan start = the create day. */
export function snapshotOf(r: Replay, planStart: string) {
  const tasks = Object.fromEntries(
    Object.entries(r.tasks).map(([k, s]) => [
      k,
      { status: s.status, ...(s.done_on ? { done_on: s.done_on } : {}), ...(s.remaining_days !== undefined ? { remaining_days: s.remaining_days } : {}) },
    ]),
  );
  return { launch_date: r.launch_date, plan_start: planStart, raci: r.raci, tasks };
}

const summary = (s: Schedule) => ({
  earliest_launch: s.earliest_launch,
  slack_days: s.slack_days,
  launch_must_move_days: s.launch_must_move_days,
  critical_path: s.critical_path,
  late: s.late,
});

/** What the engines give for one demo launch on the pinned day, in the shape of its `expect`. */
export function actualOf(l: DemoLaunch, today = demo.today) {
  const t = templates[l.template];
  if (!t) throw new Error(`unknown template ${l.template}`);
  const r = replay(t, config, l.events);
  const snap = snapshotOf(r, l.events[0]!.on);
  const applied = r.log.filter((x) => x.code === 'OK').length;
  const out: Record<string, unknown> = {
    codes: r.log.map((x) => x.code),
    details: Object.fromEntries(r.log.filter((x) => x.details.length).map((x) => [String(x.seq), x.details])),
    state: r.state,
    launch_date: r.launch_date,
    trail: { events: r.log.length, applied, refused: r.log.length - applied },
    readiness: readiness(t, config.rules, snap, today),
    gates: Object.fromEntries(evaluateGates(t, snap, today).map((g) => [g.key, g.status])),
    schedule: summary(schedule(t, snap, { mode: 'as_of', today })),
  };
  const slip = l.expect.slip as { change: unknown } | undefined;
  if (slip) {
    const s = simulateSlip(t, snap, { mode: 'as_of', today }, slip.change);
    out.slip = { change: slip.change, moved: s.moved, gates_moved: s.gates_moved, ...summary(s) };
  }
  if (l.expect.votes) out.votes = Object.fromEntries(Object.entries(r.votes ?? {}).map(([w, v]) => [w, v.vote]));
  return { r, out };
}

/** Every key of `expect` must equal the actual value, compared as canonical JSON; the problems, one line each. */
export function compare(expect: Record<string, unknown>, actual: Record<string, unknown>): string[] {
  const keys = [...new Set([...Object.keys(expect), ...Object.keys(actual)])].sort();
  return keys.flatMap((k) => (canonical(expect[k] ?? null) === canonical(actual[k] ?? null) ? [] : [`${k}: expected ${canonical(expect[k] ?? null)}, got ${canonical(actual[k] ?? null)}`]));
}

export const runDemo = () =>
  demo.launches.map((l) => {
    const { r, out } = actualOf(l);
    return { l, r, out, problems: compare(l.expect, out) };
  });

// ---- the printed report (`npm run launch:demo`)

const plural = (n: number, one: string) => `${n} ${n === 1 || n === -1 ? one : `${one}s`}`;
const days = (n: number) => plural(n, 'day');
const list = (xs: readonly string[]) => (xs.length ? xs.join(', ') : 'none');

function report() {
  const runs = runDemo();
  const lines: string[] = [
    `launch:demo: ${demo.org.name} (invented, org ${demo.org.slug}), ${demo.launches.length} launches, read on the pinned day ${demo.today}. Illustrative data only.`,
    `people: ${demo.people.length}, all invented, on example.com:`,
    ...demo.people.map((p) => `  ${p.id.padEnd(8)} ${p.name.padEnd(16)} ${p.email.padEnd(30)} ${p.role.padEnd(7)} ${p.persona}`),
  ];
  for (const { l, r, out, problems } of runs) {
    const t = templates[l.template]!;
    const tr = out.trail as { events: number; applied: number; refused: number };
    const rd = out.readiness as ReturnType<typeof readiness>;
    const sc = out.schedule as ReturnType<typeof summary>;
    lines.push('');
    lines.push(`${problems.length ? 'DIFF ' : 'match'} ${l.key}: "${r.name}" (${t.key} v${t.version}, ${r.kind}), state ${r.state}, launch date ${r.launch_date}`);
    lines.push(`      trail: ${plural(tr.events, 'event')}: ${tr.applied} applied, ${tr.refused} refused`);
    for (const x of r.log.filter((x) => x.code !== 'OK')) {
      lines.push(`      refused #${x.seq} ${x.type} by ${x.actor} on ${x.on}: ${x.code}${x.details.length ? ` [${x.details.map((d) => (d.items.length ? `${d.code} ${d.items.join(', ')}` : d.code)).join('; ')}]` : ''}`);
    }
    const open = t.order.filter((k) => r.tasks[k]!.status !== 'done' && r.tasks[k]!.remaining_days !== undefined);
    if (open.length) lines.push(`      days left: ${open.map((k) => `${k} ${days(r.tasks[k]!.remaining_days!)}`).join(', ')}`);
    lines.push(`      readiness: overall ${rd.overall}; not ready: ${list(rd.not_ready)}; at risk: ${list(rd.at_risk)}`);
    for (const w of rd.workstreams) {
      const reasons = w.reasons.map((x) => `${x.code}${x.items.length ? ` [${x.items.join(', ')}]` : ''}`).join('; ');
      lines.push(`        ${w.key.padEnd(6)} ${w.status.padEnd(9)} done ${w.done_bps} bps (${bpsText(w.done_bps)})${reasons ? `  ${reasons}` : ''}`);
    }
    lines.push(`      gates: ${Object.entries(out.gates as Record<string, string>).map(([k, s]) => `${k} ${s}`).join(', ')}`);
    lines.push(`      schedule as of ${demo.today}: earliest launch ${sc.earliest_launch}, slack ${days(sc.slack_days)}, launch must move ${days(sc.launch_must_move_days)}`);
    lines.push(`        critical path: ${sc.critical_path.join(' → ') || 'none'}; late: ${list(sc.late.map((x) => `${x.task} ${days(x.late_days)}`))}`);
    if (out.votes) lines.push(`      votes that stand: ${Object.entries(out.votes as Record<string, string>).map(([w, v]) => `${w} ${v}`).join(', ')}`);
    if (out.slip) {
      const s = out.slip as ReturnType<typeof summary> & { change: Record<string, unknown>; moved: unknown[]; gates_moved: { gate: string; from: string; to: string }[] };
      lines.push(`      slip (${Object.entries(s.change).map(([k, v]) => `${k} ${v}`).join(', ')}): ${s.moved.length} tasks moved; gates moved: ${list(s.gates_moved.map((g) => `${g.gate} ${g.from} → ${g.to}`))}`);
      lines.push(`        after: earliest launch ${s.earliest_launch}, slack ${days(s.slack_days)}, launch must move ${days(s.launch_must_move_days)}; critical path: ${s.critical_path.join(' → ')}; late: ${list(s.late.map((x) => `${x.task} ${days(x.late_days)}`))}`);
    }
    for (const p of problems) lines.push(`      ${p}`);
  }
  const events = runs.reduce((n, x) => n + x.r.log.length, 0);
  const applied = runs.reduce((n, x) => n + x.r.log.filter((y) => y.code === 'OK').length, 0);
  const bad = runs.filter((x) => x.problems.length).length;
  lines.push('');
  lines.push(`launch:demo: ${runs.length} launches, ${events} events (${applied} applied, ${events - applied} refused); ${runs.length - bad} match the hand derivation, ${bad} differ`);
  console.log(lines.join('\n'));
  return bad;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(report() ? 1 : 0);
