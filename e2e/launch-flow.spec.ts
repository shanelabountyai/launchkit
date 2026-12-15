import { expect, test, type Page } from '@playwright/test';
import { label, launchOrg } from './launch-fixture';

// Phase 3 exit criterion 1 (IMPLEMENTATION_PLAN), against the production build: a lead creates a launch, fills the
// RACI, opens readiness; owners update tasks; the lead opens the meeting; votes are cast; a refused decision shows its
// codes; the approver decides; launch day is marked; the launch is closed. The day is pinned per step (D-057); the
// path is PRD LC-01's (mini template, L 2027-04-12), and each board value below is derived by hand from PRD 6 and 7.

const status = (page: Page, out: string) => page.locator(`[data-out="${out}"] [data-status]`).first();
const ws = (page: Page, key: string) => page.locator(`tr[data-ws="${key}"]`);
const result = (page: Page, form: string) => page.getByRole('form', { name: form }).locator('[data-result]');

test('a launch from create to closed through the pages (LC-01 path)', async ({ page, context }) => {
  test.setTimeout(180_000);
  const org = await launchOrg();
  const as = async (who: Parameters<typeof org.signIn>[1], path = '') => {
    await org.signIn(context, who);
    await page.goto(`${launch}${path}`);
  };
  let launch = '';

  // 2027-03-01: the lead creates the launch from the mini template.
  await org.pin('2027-03-01');
  await org.signIn(context, 'imani');
  await page.goto(`${org.base}/new`);
  await page.locator('select[name="templateKey"]').selectOption('mini-launch');
  await page.locator('input[name="name"]').fill('Tindle 2 pilot');
  await page.locator('input[name="launchDate"]').fill('2027-04-12');
  await page.locator('select[name="sponsor"]').selectOption({ label: label('odile') });
  await page.locator('select[name="approver"]').selectOption({ label: label('wen') });
  await page.getByRole('button', { name: 'Create launch' }).click();
  await expect(page).toHaveURL(new RegExp(`${org.base}/[0-9a-f-]{36}$`));
  launch = new URL(page.url()).pathname;
  await expect(page.getByText('Viewing as of 2027-03-01 (pinned in configuration)')).toBeVisible();
  await expect(page.locator('dl [data-status]').first()).toHaveAttribute('data-status', 'draft');
  // No workstream has an Accountable: both not ready (MISSING_ACCOUNTABLE, not_ready); gate g2 (2027-04-10) upcoming.
  await expect(status(page, 'overall')).toHaveAttribute('data-status', 'not_ready');
  await expect(ws(page, 'pmm')).toContainText('No Accountable named (not ready)');
  await expect(page.locator('tr[data-gate="g2"] [data-status]').first()).toHaveAttribute('data-status', 'upcoming');

  await page.getByRole('button', { name: 'Submit plan' }).click();
  await expect(page.locator('dl [data-status]').first()).toHaveAttribute('data-status', 'planning');

  // The lead fills the RACI: pmm's Accountable is Bram.
  await page.goto(`${launch}/w/pmm`);
  await page.locator('select[name="role"]').selectOption('A');
  await page.getByRole('checkbox', { name: label('bram') }).check();
  await page.getByRole('button', { name: 'Set RACI' }).click();
  await expect(result(page, 'Set RACI')).toHaveAttribute('data-result', 'OK');
  await expect(page.locator('tr[data-raci="A"]')).toContainText(label('bram'));

  // Opening readiness with legal's Accountable missing is refused, with its code and item.
  await page.goto(launch);
  await page.getByRole('button', { name: 'Open readiness' }).click();
  await expect(result(page, 'Open readiness')).toHaveAttribute('data-result', 'PRECONDITION_FAILED');
  await expect(page.getByRole('form', { name: 'Open readiness' })).toContainText('Workstreams with no Accountable (MISSING_ACCOUNTABLE): legal');

  await page.goto(`${launch}/w/legal`);
  await page.locator('select[name="role"]').selectOption('A');
  await page.getByRole('checkbox', { name: label('ines') }).check();
  await page.getByRole('button', { name: 'Set RACI' }).click();
  await expect(result(page, 'Set RACI')).toHaveAttribute('data-result', 'OK');

  await page.goto(launch);
  await page.getByRole('button', { name: 'Open readiness' }).click();
  await expect(page.locator('dl [data-status]').first()).toHaveAttribute('data-status', 'readiness');
  // Every workstream has an A; pmm.brief is due 2027-04-07 and legal.review 2027-04-10: nothing overdue, ready.
  await expect(status(page, 'overall')).toHaveAttribute('data-status', 'ready');

  // Owners update tasks: Bram on pmm.
  await as('bram', '/w/pmm');
  await page.locator('select[name="status"]').selectOption('in_progress');
  await page.getByRole('button', { name: 'Update task' }).click();
  await expect(result(page, 'Update task')).toHaveAttribute('data-result', 'OK');
  await org.pin('2027-04-06');
  await page.goto(`${launch}/w/pmm`);
  await page.locator('select[name="status"]').selectOption('done');
  await page.locator('textarea[name="note"]').fill('Brief signed off.');
  await page.getByRole('button', { name: 'Update task' }).click();
  await expect(result(page, 'Update task')).toHaveAttribute('data-result', 'OK');
  await expect(page.locator('tr[data-task="pmm.brief"]')).toContainText('done 2027-04-06');
  await page.goto(launch);
  await expect(ws(page, 'pmm').locator('[data-bps]')).toHaveText('100%');
  await expect(ws(page, 'legal').locator('[data-bps]')).toHaveText('0%');

  // 2027-04-08: the lead opens the meeting. Readiness then is ready (PRD 4.4, seq 18).
  await org.pin('2027-04-08');
  await as('imani');
  await expect(status(page, 'overall')).toHaveAttribute('data-status', 'ready');
  await page.getByRole('button', { name: 'Open go/no-go meeting' }).click();
  await expect(page.locator('dl [data-status]').first()).toHaveAttribute('data-status', 'decision');

  await as('bram', '/meeting');
  await page.getByRole('radio', { name: 'Go', exact: true }).check();
  await page.getByRole('button', { name: 'Cast vote' }).click();
  await expect(result(page, 'Vote')).toHaveAttribute('data-result', 'OK');

  // A refused decision shows its codes: legal has not voted.
  await as('wen', '/meeting');
  await page.getByRole('radio', { name: 'Go', exact: true }).check();
  await page.getByRole('button', { name: 'Record decision' }).click();
  await expect(result(page, 'Decide')).toHaveAttribute('data-result', 'PRECONDITION_FAILED');
  await expect(page.getByRole('form', { name: 'Decide' })).toContainText('Votes missing (VOTES_MISSING): legal');

  await as('ines', '/meeting');
  await page.getByRole('radio', { name: 'Go with conditions' }).check();
  await page.locator('textarea[name="reason"]').fill('review not finished');
  await page.getByRole('button', { name: 'Cast vote' }).click();
  await expect(result(page, 'Vote')).toHaveAttribute('data-result', 'OK');

  // The approver decides a conditional go with one condition owned by Ines.
  await as('wen', '/meeting');
  await page.getByRole('radio', { name: 'Conditional go' }).check();
  await page.locator('input[name="conditions.0.id"]').fill('c1');
  await page.locator('input[name="conditions.0.text"]').fill('Legal review done before launch');
  await page.locator('select[name="conditions.0.owner"]').selectOption({ label: label('ines') });
  await page.locator('input[name="conditions.0.due"]').fill('2027-04-11');
  await page.getByRole('button', { name: 'Record decision' }).click();
  const decision = page.locator('[data-out="decision"]');
  await expect(decision).toContainText('Conditional go');
  await expect(decision.locator('[data-status]').nth(1)).toHaveAttribute('data-status', 'ready'); // readiness then
  await expect(page.locator('[data-out="refused"] tr[data-seq]')).toHaveCount(1);

  await org.pin('2027-04-09');
  await as('ines', '/w/legal');
  await page.locator('select[name="status"]').selectOption('done');
  await page.getByRole('button', { name: 'Update task' }).click();
  await expect(result(page, 'Update task')).toHaveAttribute('data-result', 'OK');

  // 2027-04-11 is before L: marking launch day is refused with its code; on 2027-04-12 it is applied.
  await org.pin('2027-04-11');
  await as('imani');
  await page.getByRole('button', { name: 'Mark launch day' }).click();
  await expect(page.getByRole('form', { name: 'Mark launch day' })).toContainText('Before the launch date (BEFORE_LAUNCH_DATE)');
  await org.pin('2027-04-12');
  await page.goto(launch);
  await page.getByRole('button', { name: 'Mark launch day' }).click();
  await expect(page.locator('dl [data-status]').first()).toHaveAttribute('data-status', 'launched');

  // 2027-04-13: closing with c1 open is refused; Ines meets c1; the lead closes the launch.
  await org.pin('2027-04-13');
  await page.goto(launch);
  await page.getByRole('button', { name: 'Close launch' }).click();
  await expect(page.getByRole('form', { name: 'Close launch' })).toContainText('Conditions still open (CONDITIONS_OPEN): c1');
  await as('ines', '/meeting');
  await page.getByRole('button', { name: 'Mark c1 met' }).click();
  await expect(page.locator('tr[data-condition="c1"]')).toContainText('met on 2027-04-13');
  await as('imani');
  await page.getByRole('button', { name: 'Close launch' }).click();
  await expect(page.locator('dl [data-status]').first()).toHaveAttribute('data-status', 'closed');
  // Both tasks were done by the gate (2027-04-06 and 2027-04-09, gate 2027-04-10): g2 met; overall ready.
  await expect(page.locator('tr[data-gate="g2"] [data-status]').first()).toHaveAttribute('data-status', 'met');
  await expect(status(page, 'overall')).toHaveAttribute('data-status', 'ready');

  // The trail holds every attempt: 19 events, 4 refused (open readiness, decide, mark launched, close).
  await page.goto(`${launch}/trail`);
  await expect(page.locator('[data-out="trail-count"]')).toHaveText('19 events: 15 applied, 4 refused.');
  await expect(page.locator('tr[data-code="PRECONDITION_FAILED"]')).toHaveCount(4);
});
