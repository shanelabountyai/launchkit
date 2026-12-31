import { expect, test, type Page } from '@playwright/test';
import { axe, launchOrg } from './launch-fixture';

// Phase 3 exit criteria 3 and 4: every launch page at 390 px, light and dark, has no sideways page scroll, shows status
// as words, and an automated axe check (axe-core's default rules, D-061) reports no violations. A check, not an audit:
// it finds what axe's rules find. Two launches from PRD 4.4: LC-01 by seq 15 (the meeting is open, one decision
// refused) and LC-01 by seq 5 (planning: the RACI form, and a refused event's result box). Each page is checked as the
// people whose forms it shows: the lead, the sponsor, an Accountable and the approver.
test.use({ viewport: { width: 390, height: 844 } });

for (const colorScheme of ['light', 'dark'] as const) {
  test(`launch pages at 390 px, ${colorScheme}`, async ({ page, context }, info) => {
    test.setTimeout(180_000);
    const org = await launchOrg();
    const launch = `${org.base}/${await org.seedLC01(15)}`;
    const planning = `${org.base}/${await org.seedLC01(5)}`;
    await org.pin('2027-04-08');
    await org.assistOn();
    await page.emulateMedia({ colorScheme });

    const check = async (name: string, path: string, p: Page = page, navigate = true) => {
      if (navigate) await p.goto(path);
      await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await p.evaluate(() => document.documentElement.scrollWidth), `${name}: page width`).toBeLessThanOrEqual(390);
      // Status as words: every pill's word is in the DOM, the glyph is hidden from assistive technology.
      for (const pill of await p.locator('[data-status]').all()) expect((await pill.innerText()).replace(/^[●◐▲○✓–]\s*/, '')).toMatch(/[A-Za-z]/);
      await p.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true });
      await expect(p, `${name}: document title`).toHaveTitle(/\S/); // after a form's refresh the title can lag the page (D-080)
      expect.soft(await axe(p), name).toEqual([]);
    };

    await org.signIn(context, 'imani');
    await check('list', org.base);
    await check('new', `${org.base}/new`);
    await check('board', launch);
    await check('workstream', `${launch}/w/legal`);
    await expect(page.getByRole('heading', { name: 'Status draft' })).toBeVisible();
    await expect(page.locator('.lk-fake strong')).toHaveText(/^(Draft from a fake model \(fixture\)|Template summary)$/);
    await check('schedule', `${launch}/schedule?kind=duration&task=legal.review&days=9#slip`);
    await expect(page.locator('[data-out="slip-must-move"]')).toBeVisible();
    await check('meeting-lead', `${launch}/meeting`);
    await check('trail', `${launch}/trail`);
    await check('settings', `${org.base}/settings`);
    await check('planning-board', planning);
    await expect(page.getByRole('form', { name: 'Move launch date' })).toBeVisible();
    await page.getByRole('button', { name: 'Open readiness' }).click(); // legal has no Accountable: refused
    await expect(page.getByRole('form', { name: 'Open readiness' }).locator('[data-result]')).toHaveAttribute('data-result', 'PRECONDITION_FAILED');
    await check('planning-board-refused', '', page, false);
    await check('planning-workstream', `${planning}/w/legal`);
    await expect(page.getByRole('form', { name: 'Set RACI' })).toBeVisible();

    await org.signIn(context, 'odile'); // the sponsor sees hold and cancel
    await check('board-sponsor', launch);
    await expect(page.getByRole('form', { name: 'Cancel launch' })).toBeVisible();

    await org.signIn(context, 'bram'); // pmm's Accountable sees the vote form
    await check('meeting-accountable', `${launch}/meeting`);
    await expect(page.getByRole('form', { name: 'Vote' })).toBeVisible();

    await org.signIn(context, 'wen'); // the approver sees the decision form
    await check('meeting-approver', `${launch}/meeting`);
    await expect(page.getByRole('form', { name: 'Decide' })).toBeVisible();
    await expect(page.locator('[data-out="refused"]')).toContainText('Votes missing (VOTES_MISSING): legal');
  });
}

test('the app works with the assist off: no draft, every launch page still reads', async ({ page, context }) => {
  const org = await launchOrg(); // no assist document saved: the assist is off (PHASE-3-PLAN decision 4 (a))
  const launch = `${org.base}/${await org.seedLC01(15)}`;
  await org.pin('2027-04-08');
  await org.signIn(context, 'bram');
  for (const path of [org.base, launch, `${launch}/w/pmm`, `${launch}/w/legal`, `${launch}/schedule`, `${launch}/meeting`, `${launch}/trail`, `${org.base}/settings`]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Status draft', exact: true }), path).toHaveCount(0);
  }
  await page.goto(`${launch}/w/pmm`);
  await expect(page.getByRole('form', { name: 'Update task' })).toBeVisible();
  await page.goto(launch);
  await expect(page.locator('[data-out="overall"] [data-status]')).toHaveAttribute('data-status', 'ready');
});
