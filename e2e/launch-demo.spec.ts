import { execSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';

// Phase 4 exit criterion 2 (IMPLEMENTATION_PLAN): docs/DEMO.md's tour, end to end, on the data `npm run seed:launch`
// writes, signing in through /demo (playwright.config.ts starts the server with DEMO_MODE=1). Every expected value is
// the hand derivation's (fixtures/demo/DERIVATION.md), which `npm run launch:demo` prints and checks against the
// engines. The tour submits nothing, so it can run again on the same database; the slip simulator writes nothing.
// Seeded as a child process, as e2e/demo.spec.ts does: the seed imports the app, which Playwright's loader cannot (F-08).
test.beforeAll(() => {
  test.setTimeout(240_000); // two seed processes; the first appends 58 events, each replaying its launch's log
  execSync('npm run seed:launch:test', { stdio: 'pipe' });
  execSync('npm run seed:launch:test', { stdio: 'pipe' }); // idempotent: the second run appends nothing
});

const PINNED = 'Viewing as of 2027-03-08 (pinned in configuration)';
const overall = (page: Page) => page.locator('[data-out="overall"] [data-status]');
const ws = (page: Page, key: string) => page.locator(`tr[data-ws="${key}"]`);
const gate = (page: Page, key: string) => page.locator(`tr[data-gate="${key}"] [data-status]`).first();
const asOf = (page: Page, out: string) => page.locator(`[data-summary="Schedule as of today"] [data-out="${out}"]`);
const trailCount = (page: Page) => page.locator('[data-out="trail-count"]');

async function signIn(page: Page, email: string) {
  await page.goto('/demo');
  await page.getByRole('button', { name: email, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your orgs' })).toBeVisible();
  await page.getByRole('link', { name: 'Quobble & Fenn', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Launches', level: 1 })).toBeVisible();
}

async function open(page: Page, name: string, tab?: 'Schedule' | 'Meeting' | 'Trail') {
  await page.goto('/o/quobble-fenn/launches');
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText(PINNED)).toBeVisible();
  if (tab) {
    await page.getByRole('navigation', { name: 'Launch' }).getByRole('link', { name: tab }).click();
    await expect(page.getByText(PINNED)).toBeVisible();
  }
}

test('the demo tour (docs/DEMO.md) on the seeded Quobble & Fenn launches', async ({ page }) => {
  test.setTimeout(180_000);

  // 1. Sign in as the launch lead. 2. Four launches, newest first.
  await signIn(page, 'imani.castellan@example.com');
  const rows = page.locator('tr[data-launch]');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toHaveAttribute('data-launch', 'Tindle 2 holiday bundle');
  const list: [string, string, string][] = [
    ['Tindle 2 holiday bundle', 'decision', '2027-03-11'],
    ['Tindle 2 partner edition', 'readiness', '2027-03-28'],
    ['Tindle 2 retail rollout', 'readiness', '2027-03-20'],
    ['Tindle 2 launch', 'readiness', '2027-04-19'],
  ];
  for (const [name, state, date] of list) {
    const row = page.locator(`tr[data-launch="${name}"]`);
    await expect(row.locator('[data-status]')).toHaveAttribute('data-status', state);
    await expect(row.locator('time')).toHaveText(date);
  }

  // 3. Tindle 2 launch: ready.
  await open(page, 'Tindle 2 launch');
  await expect(page.locator('[data-out="roles"]')).toHaveText('lead');
  await expect(overall(page)).toHaveAttribute('data-status', 'ready');
  for (const k of ['pmm', 'web', 'sales', 'legal', 'ops', 'comms']) {
    await expect(ws(page, k).locator('[data-status]').first()).toHaveAttribute('data-status', 'ready');
    await expect(ws(page, k)).toContainText('No reason applies.');
  }
  await expect(ws(page, 'pmm').locator('[data-bps]')).toHaveText('50%');
  await expect(ws(page, 'web').locator('[data-bps]')).toHaveText('0%');
  for (const g of ['t30', 't14', 't7', 't0']) await expect(gate(page, g)).toHaveAttribute('data-status', 'upcoming');
  await open(page, 'Tindle 2 launch', 'Schedule');
  await expect(asOf(page, 'earliest')).toHaveText('2027-03-28');
  await expect(asOf(page, 'slack')).toHaveText('22 days');
  await expect(asOf(page, 'must-move')).toHaveText('no');
  await expect(asOf(page, 'critical')).toHaveText('pmm.messaging → web.page_build → web.qa');
  await expect(asOf(page, 'late')).toHaveText('none');
  await open(page, 'Tindle 2 launch', 'Trail');
  await expect(trailCount(page)).toHaveText('14 events: 13 applied, 1 refused.');
  const refused = page.locator('tr[data-seq="14"]');
  await expect(refused).toHaveAttribute('data-code', 'NOT_PERMITTED');
  await expect(refused).toContainText('Lucia Farrant');
  await expect(refused).toContainText('Refused: your launch role may not do this (NOT_PERMITTED)');

  // 4. Tindle 2 retail rollout: at risk.
  await open(page, 'Tindle 2 retail rollout');
  await expect(overall(page)).toHaveAttribute('data-status', 'at_risk');
  await expect(page.locator('p.lk-head')).toContainText('At risk: Web');
  await expect(ws(page, 'web').locator('[data-status]').first()).toHaveAttribute('data-status', 'at_risk');
  await expect(ws(page, 'web').locator('[data-reason]')).toHaveText([
    'Waiting on a blocked or overdue task (at risk): web.qa:web.page_build',
    'Task overdue (at risk): web.page_build',
  ]);
  for (const k of ['pmm', 'sales', 'legal', 'ops', 'comms']) await expect(ws(page, k).locator('[data-status]').first()).toHaveAttribute('data-status', 'ready');
  await expect(gate(page, 't30')).toHaveAttribute('data-status', 'met');
  await expect(gate(page, 't14')).toHaveAttribute('data-status', 'met');
  await expect(gate(page, 't7')).toHaveAttribute('data-status', 'upcoming');
  await ws(page, 'web').getByRole('link', { name: 'Web' }).click();
  const build = page.locator('tr[data-task="web.page_build"]');
  await expect(build.locator('[data-status]')).toHaveAttribute('data-status', 'in_progress');
  await expect(build).toContainText('3 days left');
  await expect(build).toContainText('Waiting on final product shots.');
  await expect(page.getByRole('heading', { name: 'Status draft', exact: true })).toBeVisible();
  await expect(page.locator('.lk-fake strong')).toHaveText('Template summary');
  await open(page, 'Tindle 2 retail rollout', 'Schedule');
  await expect(asOf(page, 'earliest')).toHaveText('2027-03-15');
  await expect(asOf(page, 'slack')).toHaveText('5 days');
  await expect(asOf(page, 'must-move')).toHaveText('no');
  await expect(asOf(page, 'critical')).toHaveText('comms.press_release → comms.media_briefing');
  await expect(asOf(page, 'late')).toHaveText('comms.press_release 1 day late, web.page_build 4 days late, web.qa 1 day late');

  // 5. Tindle 2 partner edition: ready on the board, but the launch must move; the slip simulator.
  await open(page, 'Tindle 2 partner edition');
  await expect(overall(page)).toHaveAttribute('data-status', 'ready');
  await expect(gate(page, 't30')).toHaveAttribute('data-status', 'met');
  await ws(page, 'legal').getByRole('link', { name: 'Legal' }).click();
  await expect(page.locator('tr[data-task="legal.trademark"]')).toContainText('25 days left');
  await expect(page.locator('tr[data-task="legal.trademark"]')).toContainText('The examiner raised an objection; the filing needs a reply before registration.');
  await open(page, 'Tindle 2 partner edition', 'Schedule');
  await expect(page.locator('tr[data-task="legal.trademark"]')).toContainText('yes'); // on the critical path
  await expect(asOf(page, 'earliest')).toHaveText('2027-04-02');
  await expect(asOf(page, 'slack')).toHaveText('-5 days');
  await expect(asOf(page, 'must-move')).toHaveText('5 days');
  await expect(asOf(page, 'critical')).toHaveText('legal.trademark');
  await expect(asOf(page, 'late')).toHaveText('legal.trademark 18 days late');
  await page.locator('select[name="kind"]').selectOption('launch_date');
  await page.locator('input[name="date"]').fill('2027-04-02');
  await page.getByRole('button', { name: 'Simulate' }).click();
  const slip = page.locator('[data-out="slip"]');
  await expect(slip.locator('[data-out="slip-must-move"]')).toHaveText(
    'The launch date holds: the launch does not need to move. Earliest launch 2027-04-02 (was 2027-04-02); slack 0 days (was -5 days).',
  );
  await expect(slip.locator('tr[data-moved]')).toHaveCount(0);
  await expect(slip).toContainText('No task’s ready-on day changed.');
  await expect(slip).toContainText('Gates moved: t30 2027-02-26 → 2027-03-03, t14 2027-03-14 → 2027-03-19, t7 2027-03-21 → 2027-03-26, t0 2027-03-28 → 2027-04-02.');
  await expect(slip.locator('[data-out="critical"]')).toHaveText('legal.trademark');
  await expect(slip.locator('[data-out="late"]')).toHaveText('legal.trademark 13 days late');
  await open(page, 'Tindle 2 partner edition', 'Trail');
  await expect(trailCount(page)).toHaveText('17 events: 17 applied, 0 refused.');

  // 6. Tindle 2 holiday bundle: the go/no-go meeting with a refused decision.
  await open(page, 'Tindle 2 holiday bundle');
  await expect(page.locator('dl [data-status]').first()).toHaveAttribute('data-status', 'decision');
  await expect(overall(page)).toHaveAttribute('data-status', 'not_ready');
  await expect(page.locator('p.lk-head')).toContainText('Not ready: Product marketing');
  await expect(page.locator('p.lk-head')).toContainText('At risk: Legal');
  await expect(ws(page, 'pmm').locator('[data-reason]')).toHaveText(['Critical task overdue (not ready): pmm.brief']);
  await expect(ws(page, 'legal').locator('[data-reason]')).toHaveText(['Waiting on a blocked or overdue task (at risk): legal.review:pmm.brief']);
  await open(page, 'Tindle 2 holiday bundle', 'Meeting');
  await expect(page.locator('[data-out="meeting"]')).toContainText('The meeting is open.');
  await expect(page.locator('tr[data-vote="pmm"]')).toContainText('Go with conditions');
  await expect(page.locator('tr[data-vote="pmm"]')).toContainText('The brief still needs the final pricing line.');
  await expect(page.locator('tr[data-vote="legal"] [data-status]')).toHaveAttribute('data-status', 'go');
  const decision = page.locator('[data-out="refused"] tr[data-seq="11"]');
  await expect(page.locator('[data-out="refused"] tr[data-seq]')).toHaveCount(1);
  await expect(decision).toContainText('#11 Go by Wen Haskett');
  await expect(decision).toContainText('2027-03-08');
  await expect(decision).toContainText('Refused: a precondition failed (PRECONDITION_FAILED)');
  await expect(decision.locator('li')).toHaveText(['Conditions required (CONDITIONS_REQUIRED)', 'Override reason required: readiness is not ready (OVERRIDE_REASON_REQUIRED)']);
  await expect(page.getByText('No decision has been recorded.')).toBeVisible();
  await open(page, 'Tindle 2 holiday bundle', 'Schedule');
  await expect(asOf(page, 'earliest')).toHaveText('2027-03-12');
  await expect(asOf(page, 'must-move')).toHaveText('1 day');
  await expect(asOf(page, 'late')).toHaveText('pmm.brief 3 days late, legal.review 2 days late');
  await open(page, 'Tindle 2 holiday bundle', 'Trail');
  await expect(trailCount(page)).toHaveText('11 events: 10 applied, 1 refused.');

  // 7. The same launches as other people: what each may do comes from the engine (D-058). Nothing is submitted.
  await signIn(page, 'wen.haskett@example.com');
  await open(page, 'Tindle 2 holiday bundle', 'Meeting');
  await expect(page.getByRole('form', { name: 'Decide' })).toBeVisible();
  await expect(page.getByText('Readiness now:')).toContainText('Not ready');

  await signIn(page, 'bram.oyelaran@example.com');
  await open(page, 'Tindle 2 holiday bundle');
  await ws(page, 'pmm').getByRole('link', { name: 'Product marketing' }).click();
  await expect(page.getByRole('form', { name: 'Update task' })).toBeVisible();

  await signIn(page, 'odile.varga@example.com');
  await open(page, 'Tindle 2 launch');
  await expect(page.locator('[data-out="roles"]')).toHaveText('sponsor');
  await expect(page.getByRole('form', { name: 'Hold' })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Cancel launch' })).toBeVisible();

  // The tour wrote nothing: the trails still hold the seeded events only.
  await open(page, 'Tindle 2 holiday bundle', 'Trail');
  await expect(trailCount(page)).toHaveText('11 events: 10 applied, 1 refused.');
});
