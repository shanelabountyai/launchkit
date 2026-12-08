// Runs every golden case through the engines. Shared by `npm run launch:eval` and tests/launch/golden.test.ts.
// `expect` is a subset: every key it has must equal the actual value at that path; arrays must match exactly.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  FakeModel, canonical, checkDecision, draftSummary, evaluateGates, loadTemplate, readiness, replay, schedule,
  simulateSlip, validateTemplate, type LoadedTemplate, type Schedule,
} from '../../src/lib/launch/index';

const ROOT = join(import.meta.dirname, '..', '..');
const json = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

export const config = {
  rules: json('config/launchkit/readiness-rules.json'),
  policy: json('config/launchkit/decision-policy.json'),
  assist: json('config/launchkit/assist.json'),
};
const templates: Record<string, LoadedTemplate> = {};
for (const f of readdirSync(join(ROOT, 'config/launchkit/templates')).sort()) {
  const t = loadTemplate(json(`config/launchkit/templates/${f}`));
  templates[t.key] = t;
}
const snapshots: Record<string, { template: string }> = json('fixtures/golden/snapshots.json').snapshots;

type Case = { id: string; input: Record<string, any>; expect: Record<string, unknown> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const FAMILIES = ['templates', 'lifecycle', 'readiness', 'gates', 'schedule', 'slip', 'decisions', 'assist'] as const;

const byKey = <T extends { key: string }>(xs: T[], f: (x: T) => unknown) => Object.fromEntries(xs.map((x) => [x.key, f(x)]));
const scheduleView = (s: Schedule) => ({ ...s, tasks: byKey(s.tasks, (x) => x) });

function snap(name: string) {
  const s = snapshots[name];
  if (!s) throw new Error(`unknown snapshot ${name}`);
  return { s, t: templates[s.template]! };
}

function run(family: (typeof FAMILIES)[number], c: Case): unknown {
  const i = c.input;
  switch (family) {
    case 'templates': {
      const v = validateTemplate(i.template ?? json(`config/launchkit/templates/${i.template_ref}.v1.json`));
      return { codes: v.codes, order: v.order, message: v.message };
    }
    case 'readiness': {
      const { s, t } = snap(i.snapshot);
      const rules = { ...config.rules, severity: { ...config.rules.severity, ...(i.severity_overrides ?? {}) } };
      const r = readiness(t, rules, s, i.today);
      return { ...r, workstreams: byKey(r.workstreams, (w) => w) };
    }
    case 'gates': {
      const { s, t } = snap(i.snapshot);
      const g = evaluateGates(t, s, i.today).find((x) => x.key === i.gate)!;
      return { ...g, criteria: Object.fromEntries(g.criteria.map((x) => [x.id, x])) };
    }
    case 'schedule': {
      const { s, t } = snap(i.snapshot);
      return scheduleView(schedule(t, s, i.mode === 'plan' ? { mode: 'plan' } : { mode: 'as_of', today: i.today }));
    }
    case 'slip': {
      const { s, t } = snap(i.snapshot);
      const mode = i.mode === 'plan' ? { mode: 'plan' as const } : { mode: 'as_of' as const, today: i.today };
      return scheduleView(simulateSlip(t, s, mode, i.change));
    }
    case 'decisions': {
      const t = templates[i.template]!;
      return {
        codes: checkDecision({
          workstreams: t.wsOrder, votes: i.votes, readiness: i.readiness_overall, decision: i.decision,
          launch_date: i.launch_date, on: i.on, policy: config.policy,
        }),
      };
    }
    case 'lifecycle': {
      const r = replay(templates[i.template_ref]!, config, i.events);
      return {
        codes: r.log.map((l) => l.code),
        ok_count: r.log.filter((l) => l.code === 'OK').length,
        refused_count: r.log.filter((l) => l.code !== 'OK').length,
        details: Object.fromEntries(r.log.filter((l) => l.details.length).map((l) => [String(l.seq), l.details])),
        final: {
          state: r.state, launch_date: r.launch_date, decision: r.decision,
          conditions: Object.fromEntries((r.decision?.conditions ?? []).map((x) => [x.id, x])),
        },
      };
    }
    case 'assist':
      return draftSummary(i as never, new FakeModel(i.fake_responses), config.assist);
  }
}

/** Paths where `expect` and `actual` differ. */
export function diff(expect: unknown, actual: unknown, path = ''): string[] {
  if (expect !== null && typeof expect === 'object' && !Array.isArray(expect)) {
    if (actual === null || typeof actual !== 'object' || Array.isArray(actual)) return [`${path}: expected an object, got ${canonical(actual)}`];
    return Object.entries(expect).flatMap(([k, v]) => diff(v, (actual as Record<string, unknown>)[k], `${path}.${k}`));
  }
  return canonical(expect) === canonical(actual) ? [] : [`${path}: expected ${canonical(expect)}, got ${canonical(actual)}`];
}

export type Outcome = { family: string; id: string; problems: string[] };

export function runAll(): Outcome[] {
  const out: Outcome[] = [];
  for (const family of FAMILIES) {
    for (const c of json(`fixtures/golden/${family}.json`).cases as Case[]) {
      let problems: string[];
      try {
        problems = diff(c.expect, run(family, c));
      } catch (e) {
        problems = [`threw: ${(e as Error).message}`];
      }
      out.push({ family, id: c.id, problems });
    }
  }
  return out;
}
