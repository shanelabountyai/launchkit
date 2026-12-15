import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { BrowserContext, Page } from '@playwright/test';
import pg from 'pg';

// A fresh org per call with the PRD's people (PRD 1: p.imani lead, p.odile sponsor, p.wen approver, p.bram product
// marketing, p.ines legal), all invented, on example.com. The day the engines see is pinned by the org's `edge`
// document (as_of, D-057), so every page and append is on the day a test names. Written as SQL because Playwright's
// loader cannot import the app (stackline F-08, D-063). Sessions are inserted directly: signing in is covered by the
// template's login, demo and onboarding specs.
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL_SYSTEM ?? process.env.DATABASE_URL, max: 1, allowExitOnIdle: true }); // owner role (RLS enforce); shared by spec files, so never ended

const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

async function insert(table: string, row: Record<string, unknown>) {
  const keys = Object.keys(row);
  await db.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row));
}

export const PEOPLE = { imani: 'admin', odile: 'member', wen: 'member', bram: 'member', ines: 'member' } as const;
export type Who = keyof typeof PEOPLE;
/** The label a page shows for a person: the email, since the fixture sets no name. */
export const label = (who: Who) => `${who}@example.com`;

export async function launchOrg() {
  const orgId = randomUUID();
  const slug = `e2e-${randomBytes(5).toString('hex')}`;
  await insert('Org', { id: orgId, slug, name: 'Quobble & Fenn (E2E)', updatedAt: new Date() });

  const id = {} as Record<Who, string>;
  for (const [who, role] of Object.entries(PEOPLE) as [Who, string][]) {
    const now = new Date();
    const { rows } = await db.query(
      `INSERT INTO "User" (id, email, "totpEnrolledAt", "updatedAt") VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET "totpEnrolledAt" = EXCLUDED."totpEnrolledAt" RETURNING id`,
      [randomUUID(), label(who), role === 'admin' ? now : null, now],
    );
    id[who] = rows[0].id;
    await db.query(`INSERT INTO "Membership" ("orgId", "userId", role, "updatedAt", "createdAt") VALUES ($1, $2, $3, $4, $5)`, [orgId, id[who], role, now, new Date(now.getTime() + Object.keys(id).length)]);
  }

  const versions = new Map<string, number>();
  const config = async (kind: string, doc: unknown) => {
    const version = (versions.get(kind) ?? 0) + 1;
    versions.set(kind, version);
    const text = JSON.stringify(doc);
    await insert('LaunchConfigVersion', { id: randomUUID(), orgId, kind, version, document: text, sha256: sha256(text), createdById: id.imani });
  };

  /** Pin the day every append and read of this org uses (D-057). */
  const pin = (day: string) => config('edge', { ...json('config/launchkit/edge.json'), as_of: day });

  /** Turn the assist on: the org saves the illustrative assist document (PHASE-3-PLAN decision 4 (a)). */
  const assistOn = () => config('assist', json('config/launchkit/assist.json'));

  /** Signs `context` in as `who` in this org; the admin is TOTP-verified, as the guard needs. */
  async function signIn(context: BrowserContext, who: Who) {
    const now = new Date();
    const token = randomBytes(32).toString('base64url');
    const admin = PEOPLE[who] === 'admin';
    await insert('Session', { hash: sha256(token), userId: id[who], authAt: now, mfaAt: admin ? now : null, createdAt: now, expiresAt: new Date(now.getTime() + 3_600_000) });
    await context.clearCookies();
    await context.addCookies([{ name: '__Host-session', value: token, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  }

  /**
   * LC-01 (PRD 4.4) up to `upTo`, written as rows with the golden result codes, as the store would have written them
   * (the mini template and the illustrative rules and policy as version 1). Used by the page check only; the lifecycle
   * e2e drives every event through the pages.
   */
  let seeded = false;
  async function seedLC01(upTo: number) {
    const lc = json('fixtures/golden/lifecycle.json').cases.find((c: { id: string }) => c.id === 'LC-01');
    const ids = (v: unknown) => {
      let s = JSON.stringify(v);
      for (const who of Object.keys(PEOPLE) as Who[]) s = s.replaceAll(`"p.${who}"`, `"${id[who]}"`);
      return s;
    };
    const mini = json('config/launchkit/templates/mini-launch.v1.json');
    if (!seeded) {
      // The documents version 1, once per org; every seeded launch pins them.
      seeded = true;
      await insert('LaunchTemplateVersion', { id: randomUUID(), orgId, key: mini.key, version: 1, document: JSON.stringify(mini), sha256: sha256(JSON.stringify(mini)), createdById: id.imani });
      await config('readiness_rules', json('config/launchkit/readiness-rules.json'));
      await config('decision_policy', json('config/launchkit/decision-policy.json'));
    }
    const launchId = randomUUID();
    const events = lc.input.events.filter((e: { seq: number }) => e.seq <= upTo);
    await insert('Launch', { id: launchId, orgId, name: events[0].payload.name, kind: events[0].payload.kind, templateKey: mini.key, templateVersion: 1, rulesVersion: 1, policyVersion: 1, planStart: events[0].on });
    for (const [role, who] of [['lead', 'imani'], ['sponsor', 'odile'], ['approver', 'wen']] as const) {
      await insert('LaunchPerson', { id: randomUUID(), orgId, launchId, userId: id[who], role });
    }
    for (const e of events) {
      await insert('LaunchEvent', {
        id: randomUUID(), orgId, launchId, seq: e.seq, on: e.on, at: new Date(`${e.on}T15:00:00Z`), actorUserId: id[e.actor.slice(2) as Who],
        type: e.type, payload: ids(e.payload), code: lc.expect.codes[e.seq - 1], details: JSON.stringify(lc.expect.details[String(e.seq)] ?? []),
      });
    }
    return launchId;
  }

  return { slug, base: `/o/${slug}/launches`, id, pin, assistOn, signIn, seedLC01 };
}

const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

/**
 * An automated accessibility check with axe-core's default rules, no rule disabled and no element excluded (D-061).
 * axe-core 4.13.0 is already installed (eslint-plugin-jsx-a11y depends on it), so no dependency is added. A check, not
 * an audit: it finds what axe's rules find. Returns one line per violation: rule id, impact, the elements' selectors.
 */
export async function axe(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: Document) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> } }).axe.run(document);
    return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
}
