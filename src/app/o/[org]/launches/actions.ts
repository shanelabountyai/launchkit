'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { notRef, orgAction, ref } from '@/core/authz/action';
import type { OrgCtx } from '@/core/authz/guards';
import { Refused } from '@/core/errors';
import type { EventType } from '@/lib/launch';
import * as store from './store';

// PHASE-2-PLAN 2.6: one server action per lifecycle event, plus create, template upload and configuration. Creating a
// launch, uploading a template and saving configuration need org.update (owner, admin; PHASE-2-PLAN decision 2, PRD 13).
// An event needs only membership: the lifecycle engine answers NOT_PERMITTED to someone without the launch role, and
// that refusal is recorded (PRD 4.3). Fields are plain strings, enums and ref()s so every value reaches the store, which
// looks the launch up (notFound for another org's id) and checks the people it names before the engine judges the rest
// (D-046, D-053). Nothing here sets a state: the engine replays the log.

const text = (max: number) => z.string().max(max);
const launchId = ref('launch');
const person = ref('member');
const refresh = (ctx: OrgCtx) => revalidatePath(`/o/${ctx.slug}/launches`, 'layout');

/** Present only the fields the user gave, so the engine's strict payload schema sees exactly what was sent. */
const given = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

async function send(ctx: OrgCtx, id: string, type: EventType, payload: Record<string, unknown>) {
  const r = await store.appendEvent(ctx, id, type, given(payload));
  refresh(ctx);
  if (r.code !== 'OK') return { error: `Not applied: ${r.code}.`, ...r };
  return { notice: `Recorded as event ${r.seq}.`, ...r };
}

const only = z.object({ launchId });

export const createLaunch = orgAction(
  'org.update',
  z.object({ templateKey: text(100), name: text(200), kind: z.enum(['product', 'campaign', 'rebrand']), launchDate: text(10), sponsor: person, approver: person }),
  async (ctx, i) => {
    const r = await store.createLaunch(ctx, i);
    refresh(ctx);
    if (r.code !== 'OK') return { error: `Not created: ${r.code}.`, ...r };
    return { notice: 'Launch created.', ...r };
  },
);

export const submitPlan = orgAction(null, only, (ctx, i) => send(ctx, i.launchId, 'submit_plan', {}));

export const setRaci = orgAction(
  null,
  z.object({ launchId, workstream: text(100), role: z.enum(['R', 'A', 'C', 'I']), people: z.array(person).max(50) }),
  (ctx, i) => send(ctx, i.launchId, 'set_raci', { workstream: i.workstream, role: i.role, people: i.people }),
);

export const openReadiness = orgAction(null, only, (ctx, i) => send(ctx, i.launchId, 'open_readiness', {}));

export const updateTask = orgAction(
  null,
  z.object({
    launchId,
    task: text(100),
    status: z.enum(['not_started', 'in_progress', 'blocked', 'done']).optional(),
    remainingDays: text(12).optional(),
    note: text(1000).optional(),
  }),
  (ctx, i) =>
    send(ctx, i.launchId, 'update_task', {
      task: i.task,
      status: i.status,
      // Whole digits become a number; anything else is passed on as typed, so the engine records INVALID_PAYLOAD.
      remaining_days: i.remainingDays !== undefined && /^\d{1,9}$/.test(i.remainingDays) ? Number(i.remainingDays) : i.remainingDays,
      note: i.note,
    }),
);

export const moveLaunchDate = orgAction(null, z.object({ launchId, newDate: text(10) }), (ctx, i) => send(ctx, i.launchId, 'move_launch_date', { new_date: i.newDate }));

export const openDecision = orgAction(null, only, (ctx, i) => send(ctx, i.launchId, 'open_decision', {}));

export const castVote = orgAction(
  null,
  z.object({ launchId, workstream: text(100), vote: z.enum(['go', 'go_with_conditions', 'no_go']), reason: text(2000).optional() }),
  (ctx, i) => send(ctx, i.launchId, 'vote', { workstream: i.workstream, vote: i.vote, reason: i.reason }),
);

export const decide = orgAction(
  null,
  z.object({
    launchId,
    outcome: z.enum(['go', 'conditional_go', 'no_go', 'hold']),
    reason: text(2000).optional(),
    overrideReason: text(2000).optional(),
    newLaunchDate: text(10).optional(),
    // Every field optional (D-068): a condition missing a field still reaches the engine, which records INVALID_PAYLOAD.
    conditions: z.array(z.object({ id: notRef(text(100)).optional(), text: text(1000).optional(), owner: person.optional(), due: text(10).optional() })).max(50).optional(),
  }),
  (ctx, i) =>
    send(ctx, i.launchId, 'decide', {
      outcome: i.outcome,
      reason: i.reason,
      override_reason: i.overrideReason,
      new_launch_date: i.newLaunchDate,
      conditions: i.conditions,
    }),
);

export const meetCondition = orgAction(null, z.object({ launchId, condition: text(100) }), (ctx, i) => send(ctx, i.launchId, 'meet_condition', { condition: i.condition }));

export const markLaunched = orgAction(null, only, (ctx, i) => send(ctx, i.launchId, 'mark_launched', {}));

export const closeLaunch = orgAction(null, only, (ctx, i) => send(ctx, i.launchId, 'close', {}));

export const holdLaunch = orgAction(null, z.object({ launchId, reason: text(2000) }), (ctx, i) => send(ctx, i.launchId, 'hold', { reason: i.reason }));

export const resumeLaunch = orgAction(null, only, (ctx, i) => send(ctx, i.launchId, 'resume', {}));

export const cancelLaunch = orgAction(null, z.object({ launchId, reason: text(2000) }), (ctx, i) => send(ctx, i.launchId, 'cancel', { reason: i.reason }));

function parse(doc: string): unknown {
  try {
    return JSON.parse(doc);
  } catch {
    throw new Refused('That is not valid JSON.');
  }
}

/** A whole template document as the key's next version (PHASE-2-PLAN decision 3), audited with its SHA-256. */
export const uploadTemplate = orgAction('org.update', z.object({ doc: text(500_000) }), async (ctx, i) => {
  const r = await store.uploadTemplate(ctx, parse(i.doc));
  refresh(ctx);
  return { notice: `${r.key}: version ${r.version}.`, ...r };
});

/** A whole configuration document as the kind's next version. Launches keep the versions they pinned (D-043). */
export const saveLaunchConfig = orgAction('org.update', z.object({ kind: z.enum(store.CONFIG_KINDS), doc: text(200_000) }), async (ctx, i) => {
  const r = await store.saveConfig(ctx, i.kind, parse(i.doc));
  refresh(ctx);
  return { notice: `${r.kind}: version ${r.version}.`, ...r };
});
