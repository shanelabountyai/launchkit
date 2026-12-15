import { expect, test } from '@playwright/test';
import { label, launchOrg } from './launch-fixture';

// Phase 3 exit criterion 2: the slip simulator shows SL-02's moved tasks and "launch must move 2 days" on the fixture
// launch. The fixture launch is PRD 9.3's: the product template, plan start 2027-02-01, L 2027-03-15, nothing done.
// Viewed as of its plan start (pinned, D-057), the as-of schedule equals the plan (PRD 9.1: anchor today, every task at
// its full duration), so SL-02's figures apply unchanged. Expected values are PRD 9.3's, copied, not computed.

test('SL-02: legal.claims_review takes 20 days instead of 5', async ({ page, context }) => {
  const org = await launchOrg();
  await org.pin('2027-02-01');
  await org.signIn(context, 'imani');
  await page.goto(`${org.base}/new`);
  await page.locator('select[name="templateKey"]').selectOption('product-launch');
  await page.locator('input[name="name"]').fill('Tindle 2');
  await page.locator('input[name="launchDate"]').fill('2027-03-15');
  await page.locator('select[name="sponsor"]').selectOption({ label: label('odile') });
  await page.locator('select[name="approver"]').selectOption({ label: label('wen') });
  await page.getByRole('button', { name: 'Create launch' }).click();
  await expect(page).toHaveURL(new RegExp(`${org.base}/[0-9a-f-]{36}$`));

  await page.getByRole('link', { name: 'Schedule' }).click();
  // CP-01 before the change: earliest launch 2027-03-03, nothing to move.
  await expect(page.locator('[data-out="earliest"]').first()).toHaveText('2027-03-03');
  await page.locator('select[name="kind"]').selectOption('duration');
  await page.locator('select[name="task"]').selectOption('legal.claims_review');
  await page.locator('input[name="days"]').fill('20');
  await page.getByRole('button', { name: 'Simulate' }).click();

  const slip = page.locator('[data-out="slip"]');
  await expect(slip.locator('[data-out="slip-must-move"]')).toContainText('Launch must move 2 days.');
  await expect(slip.locator('[data-out="slip-must-move"]')).toContainText('Earliest launch 2027-03-17');
  const rows = slip.locator('tr[data-moved]');
  await expect(rows).toHaveCount(6);
  const expected = [
    ['legal.claims_review', '2027-02-23', '2027-03-10', '+15 days'],
    ['comms.press_release', '2027-02-27', '2027-03-14', '+15 days'],
    ['comms.media_briefing', '2027-03-02', '2027-03-17', '+15 days'],
    ['ops.support_kb', '2027-02-27', '2027-03-14', '+15 days'],
    ['sales.training', '2027-02-25', '2027-03-12', '+15 days'],
    ['web.qa', '2027-03-03', '2027-03-13', '+10 days'],
  ];
  for (const [i, [task, from, to, change]] of expected.entries()) {
    await expect(rows.nth(i).locator('td')).toHaveText([task!, from!, to!, change!]);
  }
  await expect(slip.locator('[data-out="critical"]')).toHaveText('pmm.positioning → pmm.messaging → legal.claims_review → comms.press_release → comms.media_briefing');
  await expect(slip.locator('[data-out="late"]')).toHaveText(
    'legal.claims_review 12 days late, comms.press_release 8 days late, comms.media_briefing 4 days late, ops.support_kb 5 days late, sales.training 6 days late, web.qa 5 days late',
  );
  // The simulator wrote nothing: the trail still holds the one create event.
  await page.getByRole('link', { name: 'Trail' }).click();
  await expect(page.locator('[data-out="trail-count"]')).toHaveText('1 event: 1 applied, 0 refused.');
});
