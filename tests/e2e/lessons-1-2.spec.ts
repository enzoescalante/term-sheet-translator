import { expect, test, type Page } from '@playwright/test';

const amount = (page: Page) => page.locator('.payout-asks');
const slider = (page: Page) => page.getByRole('slider');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function open(page: Page, id: number, step = 'guess') {
  await page.goto(`/#/lesson/${id}/${step}`);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test('lesson 1 goes from 4% to 10% and works through why', async ({ page }) => {
  await open(page, 1);
  await expect(amount(page)).toContainText('4%');
  await expect(page.locator('#app')).not.toContainText('10%');
  await slider(page).fill('7');
  await press(page, 'Check my guess');
  await expect(amount(page)).toContainText('10%');
  await expect(page.locator('.tick-label')).toHaveText(['Before: 4%', 'Your guess: 7%']);
  await expect(page.locator('.payout-change')).toHaveText('6 points more');
  await expect(page.locator('.frame-takeaway')).toContainText('Your guess was 3 points too low.');
  await expect(page.locator('.frame-takeaway')).toContainText('The phrase "the $8M valuation cap" caused this change.');

  await press(page, 'See why');
  await expect(page.locator('.lesson-why li')).toHaveText([
    'The cap lets the SAFE investor buy shares as if the company were worth $8M, not $20M.',
    'So it pays $0.40 where the new investors pay a dollar.',
    "Each dollar buys 2.5 times what a new investor's dollar buys. The investor owns 10%, not 4%.",
    'The founders make room, going from 76% to 70%.',
  ]);
});

test('lesson 2 goes from 70% to 61.25%, then marks 63% if the new investors made room too', async ({ page }, info) => {
  await open(page, 2);
  await expect(amount(page)).toContainText('70%');
  await expect(page.locator('#app')).not.toContainText('61.25');
  await slider(page).fill('65');
  await press(page, 'Check my guess');
  await expect(amount(page)).toContainText('61.25%');
  // The other version waits for the step that explains it.
  await expect(page.locator('.tick-label')).toHaveText(['Before: 70%', 'Your guess: 65%']);
  await expect(page.locator('#app')).not.toContainText('63%');
  await expect(page.locator('.payout-change')).toHaveText('8.8 points less');
  await expect(page.locator('.frame-takeaway')).toContainText('The phrase "and the new option pool" caused this change.');

  await press(page, 'See why');
  await expect(page.locator('.lesson-why')).toContainText('the new investors still get their full 20%');
  await expect(page.locator('.lesson-why')).toContainText('The whole 10% comes from the founders and the SAFE investor.');
  await expect(page.locator('.lesson-why')).toContainText(
    'Had the new investors made room too, they would own 18%, and the founders 63%.',
  );
  // A phone shows only a small bar here, so the words carry it.
  if (info.project.name !== 'phone') {
    await expect(page.locator('.tick-label').last()).toHaveText('If new investors make room too: 63%');
  }
});

test('a gain is hatched from the old amount to the new one', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 1, 'reveal');
  const share = await page.locator('.payout-track').evaluate((track) => {
    const { left, width } = track.getBoundingClientRect();
    const end = (part: string) => (track.querySelector(part)!.getBoundingClientRect().right - left) / width;
    return { kept: end('.payout-kept'), fill: end('.payout-fill') };
  });
  expect(share.kept).toBeCloseTo(0.04, 2);
  expect(share.fill).toBeCloseTo(0.1, 2);
  await expect(page.locator('.payout-fill')).toHaveCSS('background-image', /169, 180, 194/);
});

test('lesson 1 leads to 2, then 3, then the sandbox', async ({ page }) => {
  await open(page, 1);
  for (const id of [1, 2, 3]) {
    for (const step of ['guess', 'reveal', 'why']) {
      await expect(page).toHaveURL(new RegExp(`#/lesson/${id}/${step}$`));
      await expect(page.getByText(`Lesson ${id} of 3`, { exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Skip to sandbox' })).toBeVisible();
      await page.locator('.main-button').click();
    }
  }
  await expect(page).toHaveURL(/#\/sandbox$/);
});

test('the last button of each lesson says what comes next', async ({ page }) => {
  for (const [id, next] of [
    [1, 'Next: the option pool'],
    [2, 'Next: who gets paid first'],
    [3, 'Change the deal yourself'],
  ] as const) {
    await open(page, id, 'why');
    await expect(page.locator('.main-button')).toHaveText(next);
  }
});

test('on a phone the last step repeats only a small bar', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await open(page, 2, 'why');
  await expect(page.locator('.payout-compact')).toHaveCount(1);
  await expect(page.locator('.payout-track')).toHaveCount(0);
});

test.describe('the guess step on a phone', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'phone'));

  for (const id of [1, 2, 3]) {
    test(`lesson ${id} asks before it shows the contract`, async ({ page }) => {
      await open(page, id);
      // The whole question fits the first view, with room for the browser's own bars.
      const bottom = await page.locator('.main-button').evaluate((el) => el.getBoundingClientRect().bottom);
      expect(bottom).toBeLessThanOrEqual(640);

      // What is seen, what is read aloud, and what Tab reaches all go in the same order.
      const parts = ['h1', '.frame-intro p', '.lesson-before', 'input[type=range]', '.main-button', '.lesson-not-sure', '.frame-paper', '.frame-money'];
      const { tops, inOrder } = await page.evaluate((all) => {
        const found = all.map((part) => document.querySelector(part)!);
        return {
          tops: found.map((el) => el.getBoundingClientRect().top),
          inOrder: found.slice(1).every((el, i) => found[i]!.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
        };
      }, parts);
      expect(inOrder).toBe(true);
      expect(tops).toEqual([...tops].sort((a, b) => a - b));

      await slider(page).focus();
      const reached: string[] = [];
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab');
        reached.push((await page.locator(':focus').evaluate((el) => el.className || el.tagName)).trim());
      }
      expect(reached).toEqual(['step-button step-more', 'main-button', expect.stringContaining('lesson-not-sure'), 'SUMMARY']);
    });
  }

  test('keeps the second choice away from the main button', async ({ page }) => {
    await open(page, 3);
    const gap = await page.evaluate(() => {
      const box = (part: string) => document.querySelector(part)!.getBoundingClientRect();
      return box('.lesson-not-sure').top - box('.main-button').bottom;
    });
    expect(gap).toBeGreaterThanOrEqual(24);
  });

  test('goes back to two panels side by side when the window grows, with the guess kept', async ({ page }) => {
    await open(page, 3);
    await slider(page).fill('9');
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator('.lesson-before')).toHaveCount(0);
    await expect(page.locator('.frame-paper')).toHaveCount(1);
    await expect(slider(page)).toHaveValue('9');
  });
});
