import { createHash } from 'node:crypto';
import { dbSystem as db } from '@/core/db/system';
import type { Prisma } from '@/generated/prisma/client';
import { canonical } from '@/lib/launch';
import decisionPolicy from '../../config/launchkit/decision-policy.json';
import readinessRules from '../../config/launchkit/readiness-rules.json';
import miniLaunch from '../../config/launchkit/templates/mini-launch.v1.json';

// CLONE-OWNED. The INV-01..04 harness seeds these rows in both fixture orgs, so it can drive
// actions whose inputs use ref('<model>') for the clone's own tables. Return { model: id } for
// one row of each model, owned by `org.orgId`. INV-29 (RLS enforce) calls it too, so every org-owned clone table has rows to scope.
// launchkit: one row in each of its five tables (two configuration versions, so the launch's pinned rules and policy
// both exist). Fixed ids per org key: the harness re-seeds after a TRUNCATE before every call.
// The fixture launch was created on 2026-01-05 by the org's owner, who is also its sponsor and approver, so the
// harness's calls reach the lifecycle rules instead of all stopping at OUT_OF_ORDER.
const sha256 = (doc: unknown) => createHash('sha256').update(canonical(doc), 'utf8').digest('hex');

export async function seedApp(org: { orgId: string; userId: string }, key: 'a' | 'b'): Promise<Record<string, string>> {
  const { orgId, userId } = org;
  const id = (n: number) => `00000000-0000-4000-9000-0000000${key}${String(n).padStart(4, '0')}`;
  const doc = (d: unknown) => ({ document: d as Prisma.InputJsonValue, sha256: sha256(d), createdById: userId });
  await db.launchTemplateVersion.create({ data: { id: id(1), orgId, key: miniLaunch.key, version: 1, ...doc(miniLaunch) } });
  await db.launchConfigVersion.create({ data: { id: id(2), orgId, kind: 'readiness_rules', version: 1, ...doc(readinessRules) } });
  await db.launchConfigVersion.create({ data: { id: id(3), orgId, kind: 'decision_policy', version: 1, ...doc(decisionPolicy) } });
  const launch = await db.launch.create({
    data: { id: id(4), orgId, name: `Fixture launch ${key}`, kind: 'product', templateKey: miniLaunch.key, templateVersion: 1, rulesVersion: 1, policyVersion: 1, planStart: new Date('2026-01-05T00:00:00Z') },
  });
  const payload = { name: `Fixture launch ${key}`, kind: 'product', launch_date: '2027-04-12', sponsor: userId, approver: userId };
  await db.launchEvent.create({
    data: { id: id(5), orgId, launchId: launch.id, seq: 1, on: new Date('2026-01-05T00:00:00Z'), at: new Date('2026-01-05T15:00:00Z'), actorUserId: userId, type: 'create', payload, code: 'OK', details: [] },
  });
  for (const [n, role] of [[6, 'lead'], [7, 'sponsor'], [8, 'approver']] as const) {
    await db.launchPerson.create({ data: { id: id(n), orgId, launchId: launch.id, userId, role } });
  }
  return { launch: launch.id };
}

// CLONE-OWNED. The clone's models with no orgId column, i.e. outside tenancy and RLS on purpose (INV-42, v1.7.0). Name
// each one with a comment saying why; a model without orgId that is not here (or in core's list) fails INV-42.
export const GLOBAL_MODELS: readonly string[] = [];
