// Templates as data (PRD section 5): schema, the five validation codes in order, and the topological order.
import { z } from 'zod';
import { findCycle, topoOrder } from './graph';
import { uniqSorted } from './num';

const Key = z.string().regex(/^[a-z][a-z0-9_.-]*$/);
const Scope = z.union([z.literal('all'), z.array(Key)]);

export const Criterion = z.discriminatedUnion('kind', [
  z.object({ id: Key, kind: z.literal('task_done'), task: Key }),
  z.object({ id: Key, kind: z.literal('due_tasks_done'), critical_only: z.boolean(), workstreams: Scope }),
  z.object({ id: Key, kind: z.literal('accountable_named'), workstreams: Scope.default('all') }),
]);

export const TemplateSchema = z.object({
  key: Key,
  version: z.number().int().min(1),
  kind: z.enum(['product', 'campaign', 'rebrand']),
  illustrative: z.boolean().optional(),
  note: z.string().optional(),
  workstreams: z.array(z.object({ key: Key, name: z.string().min(1) })),
  tasks: z.array(
    z.object({
      key: Key,
      workstream: Key,
      title: z.string().min(1),
      duration_days: z.number().int().min(1),
      due_offset_days: z.number().int().min(1),
      critical: z.boolean(),
      depends_on: z.array(Key),
    }),
  ),
  gates: z.array(
    z.object({ key: Key, label: z.string().min(1), offset_days: z.number().int().min(0), criteria: z.array(Criterion) }),
  ),
});

export type Template = z.infer<typeof TemplateSchema>;
export type TemplateTask = Template['tasks'][number];
export type TemplateCode = 'DUPLICATE_KEY' | 'UNKNOWN_WORKSTREAM' | 'UNKNOWN_TASK' | 'CYCLE' | 'DUPLICATE_GATE_OFFSET';
export type CodeItems<C extends string = string> = { code: C; items: string[] };

export type Validation = { codes: CodeItems<TemplateCode>[]; order: string[]; message?: string };

function dupes(keys: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const k of keys) {
    if (seen.has(k)) out.push(k);
    else seen.add(k);
  }
  return out;
}

/** First occurrence of each task key (PRD 5.2: only the first of duplicate tasks enters the graph). */
export function firstTasks(t: Template): TemplateTask[] {
  const seen = new Set<string>();
  const out: TemplateTask[] = [];
  for (const x of t.tasks) {
    if (seen.has(x.key)) continue;
    seen.add(x.key);
    out.push(x);
  }
  return out;
}

/** Schema check first (throws a ZodError on a malformed document), then the codes of PRD 5.2, all that apply, in order. */
export function validateTemplate(raw: unknown): Validation & { template: Template } {
  const t = TemplateSchema.parse(raw);
  const codes: CodeItems<TemplateCode>[] = [];
  const criteria = t.gates.flatMap((g) => g.criteria);
  const dup = uniqSorted([
    ...dupes(t.workstreams.map((w) => w.key)),
    ...dupes(t.tasks.map((x) => x.key)),
    ...dupes(t.gates.map((g) => g.key)),
    ...dupes(criteria.map((c) => c.id)),
  ]);
  if (dup.length) codes.push({ code: 'DUPLICATE_KEY', items: dup });

  const ws = new Set(t.workstreams.map((w) => w.key));
  const unknownWs = t.tasks.filter((x) => !ws.has(x.workstream)).map((x) => `${x.key}:${x.workstream}`);
  for (const c of criteria) {
    if (c.kind !== 'task_done' && c.workstreams !== 'all') {
      for (const w of c.workstreams) if (!ws.has(w)) unknownWs.push(`${c.id}:${w}`);
    }
  }
  if (unknownWs.length) codes.push({ code: 'UNKNOWN_WORKSTREAM', items: uniqSorted(unknownWs) });

  const tasks = firstTasks(t);
  const known = new Set(tasks.map((x) => x.key));
  const unknownTask: string[] = [];
  for (const x of t.tasks) for (const d of x.depends_on) if (!known.has(d)) unknownTask.push(`${x.key}:${d}`);
  for (const c of criteria) if (c.kind === 'task_done' && !known.has(c.task)) unknownTask.push(`${c.id}:${c.task}`);
  if (unknownTask.length) codes.push({ code: 'UNKNOWN_TASK', items: uniqSorted(unknownTask) });

  const edges = knownEdges(tasks);
  const { order, remaining } = topoOrder(tasks.map((x) => x.key), edges);
  let message: string | undefined;
  if (remaining.length) {
    const cycle = findCycle(remaining, edges);
    codes.push({ code: 'CYCLE', items: cycle });
    message = cycle.join(' depends on ');
  }

  const offsets = dupes(t.gates.map((g) => String(g.offset_days)));
  if (offsets.length) codes.push({ code: 'DUPLICATE_GATE_OFFSET', items: uniqSorted(offsets) });

  return { template: t, codes, order, ...(message ? { message } : {}) };
}

export function knownEdges(tasks: readonly TemplateTask[]): Map<string, string[]> {
  const known = new Set(tasks.map((x) => x.key));
  return new Map(tasks.map((x) => [x.key, x.depends_on.filter((d) => known.has(d))]));
}

export class TemplateInvalid extends Error {
  constructor(readonly codes: CodeItems<TemplateCode>[]) {
    super(`template invalid: ${codes.map((c) => `${c.code} [${c.items.join(', ')}]`).join('; ')}`);
  }
}

/** A template the other engines can use: valid, with its topological order. Throws TemplateInvalid otherwise. */
export type LoadedTemplate = Template & { order: string[]; byKey: Map<string, TemplateTask>; wsOrder: string[] };

export function loadTemplate(raw: unknown): LoadedTemplate {
  const v = validateTemplate(raw);
  if (v.codes.length) throw new TemplateInvalid(v.codes);
  const byKey = new Map(v.template.tasks.map((x) => [x.key, x]));
  return { ...v.template, order: v.order, byKey, wsOrder: v.template.workstreams.map((w) => w.key) };
}

