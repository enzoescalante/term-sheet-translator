import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { listen } from './listen.ts';

const words = JSON.parse(readFileSync(new URL('../../content/words.json', import.meta.url), 'utf8'));

const PREFERENCES_USE_ALL = "The investors' preferences use up the whole sale price.";
const PRICE_NOTE = 'The sale price is not a contract term. The contract decides how it is split.';
const LAST_CHANGE = 'The phrase behind the last term change';
const CAP_NOTE = 'This cap is too high to change anything here.';

const money = (page: Page) => page.locator('.frame-money');
const amount = (page: Page) => money(page).locator('.payout-amount');
const summary = (page: Page) => page.locator('.sandbox-summary');
/** The phrase in the contract, lit or not. */
const phrase = (page: Page) => page.locator('.clause-excerpt mark');
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true });
const choice = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const pinned = (page: Page) => page.locator('.frame-pinned.is-shown');

async function open(page: Page) {
  await page.goto('/#/sandbox');
  await expect(page.locator('h1')).toHaveText('Sandbox');
  await page.evaluate(() => document.fonts.ready);
}

/** The opening sentence. A phone leaves it out, to make room for the first control. */
async function expectStart(page: Page) {
  if (page.viewportSize()!.width < 768) await expect(summary(page)).toHaveCount(0);
  else await expect(summary(page)).toHaveText('This is the deal from the lessons.');
}

/** Past the half second in which changes to one slider count as one. */
const rest = (page: Page) => page.waitForTimeout(600);

/** One way to use every control, from the top down. */
const uses: [name: string, control: (page: Page) => Locator, use: (control: Locator) => Promise<void>][] = [
  ['sale price', (page) => slider(page, 'Sale price'), (control) => control.fill('30')],
  ['cap', (page) => slider(page, 'SAFE valuation cap'), (control) => control.fill('12')],
  ['no cap', (page) => page.getByRole('checkbox', { name: 'No cap' }), (control) => control.check()],
  ['pool', (page) => slider(page, 'New option pool'), (control) => control.fill('15')],
  ['who makes room', (page) => choice(page, 'Everyone'), (control) => control.check()],
  ['preference', (page) => choice(page, '2x, double'), (control) => control.check()],
  ['participation', (page) => choice(page, 'Participating'), (control) => control.check()],
];

test('opens on the lesson deal with the participation clause explained and nothing lit', async ({ page }) => {
  await open(page);
  await expect(amount(page)).toHaveText('$7.66M');
  await expect(phrase(page)).toHaveText('the greater of its 1x preference or its as-converted share');
  await expect(page.locator('mark.lit')).toHaveCount(0);
  await expect(page.getByText(LAST_CHANGE)).toHaveCount(0);
  const paper = page.locator('.frame-paper');
  await expect(paper).toContainText('From the charter, a company document');
  await expect(paper.getByText(words.clauses.find((clause: { id: string }) => clause.id === 'participation').plain)).toBeVisible();
  await expect(paper.getByText('It does not receive both.')).toBeVisible();
  await expectStart(page);
  await expect(page.locator('.tick-label')).toHaveCount(0);
  await expect(page.locator('.sandbox-owns')).toHaveText(
    /Who owns the company after the round.*Founders.*61\.25%.*Team.*10%.*SAFE.*8\.75%.*Series A.*20%/,
  );
});

test('switching participation shows the loss and lights that clause', async ({ page }) => {
  await open(page);
  await choice(page, 'Participating').check();
  await expect(amount(page)).toHaveText('$5.51M');
  await expect(phrase(page)).toHaveText('also shares in what remains');
  await expect(phrase(page)).toHaveClass('lit');
  await expect(page.locator('.frame-paper').getByText(LAST_CHANGE)).toBeVisible();
  await expect(page.locator('.tick-label')).toHaveText('Lesson deal: $7.66M');
  await expect(page.locator('.payout-change')).toHaveText('about $2.1M less');
  await expect(summary(page)).toHaveText("The founders receive about $2.1M less than with the lesson deal's terms.");

  await choice(page, 'Non-participating').check();
  await expect(phrase(page)).toHaveText('the greater of its 1x preference or its as-converted share');
  // Back on the lesson deal's terms, so there is nothing left to compare.
  await expect(page.locator('.tick-label')).toHaveCount(0);
  await expect(page.locator('.payout-change')).toHaveCount(0);
  await expect(summary(page)).toHaveText('This is the deal from the lessons.');
});

test('always shows the clause in force for the term changed last', async ({ page }) => {
  await open(page);
  await page.getByRole('checkbox', { name: 'No cap' }).check();
  await expect(phrase(page)).toHaveText('No valuation cap applies');
  await expect(page.locator('.sandbox-owns')).toContainText('66%');
  await expect(phrase(page)).toHaveClass('lit');
  await slider(page, 'New option pool').fill('12');
  await expect(phrase(page)).toHaveText('and the new option pool');
  await choice(page, 'Everyone').check();
  await expect(phrase(page)).toHaveText('does not include the new option pool');
  await expect(page.locator('.clause-excerpt')).toContainText(/That count .*does not include the new option pool, which/);
  await slider(page, 'New option pool').fill('0');
  await expect(phrase(page)).toHaveText('No new option pool is created');
  await choice(page, '2x, double').check();
  await expect(phrase(page)).toHaveText('equal to 2x the money paid for its shares');
  await page.getByRole('checkbox', { name: 'No cap' }).uncheck();
  await expect(phrase(page)).toHaveText('the $8M valuation cap');
});

test('the sale price keeps the last clause and says it is not a term', async ({ page }) => {
  await open(page);
  await expect(page.getByText(PRICE_NOTE)).toHaveCount(0);
  await choice(page, '2x, double').check();
  await slider(page, 'Sale price').fill('20');
  await expect(money(page).getByText('Who gets the $20M', { exact: true })).toBeVisible();
  await expect(phrase(page)).toHaveText('equal to 2x the money paid for its shares');
  // Beside the contract on a wide window, and under the control elsewhere.
  await expect(page.getByText(PRICE_NOTE)).toHaveCount(1);
  await expect(page.getByText(PRICE_NOTE)).toBeVisible();
  await expect(money(page).locator('.payout-of')).toHaveText('of $20M');
});

test('says why the founders receive nothing', async ({ page }) => {
  await open(page);
  const price = slider(page, 'Sale price');
  for (const [value, why] of [
    ['6', PREFERENCES_USE_ALL],
    ['3', PREFERENCES_USE_ALL],
    ['0', 'There is nothing to split.'],
  ] as const) {
    await price.fill(value);
    await expect(amount(page)).toHaveText('$0.00M');
    await expect(summary(page)).toContainText(why);
    await expect(money(page).locator('.payout-split')).toBeVisible();
    await expect(page.locator('#app')).not.toContainText(/NaN|undefined|Infinity/);
  }
  await price.fill('6.5');
  await expect(amount(page)).not.toHaveText('$0.00M');
  await expect(summary(page)).not.toContainText(PREFERENCES_USE_ALL);
});

test('the sale price moves the lesson deal too, so participating shows its loss at every price', async ({ page }) => {
  await open(page);
  const label = page.locator('.tick-label');
  // The price alone changes no term, so there is nothing to compare with.
  await slider(page, 'Sale price').fill('30');
  await expect(label).toHaveCount(0);
  await expect(summary(page)).toHaveText("These are the lesson deal's terms, at a $30M sale.");
  await expect(page.locator('mark.lit')).toHaveCount(0);

  await choice(page, 'Participating').check();
  for (const [price, lesson, loss] of [
    ['10', '$3.44M', 'about $1.0M'],
    ['30', '$18.38M', 'about $3.7M'],
    ['100', '$61.25M', 'about $3.7M'],
  ] as const) {
    await slider(page, 'Sale price').fill(price);
    await expect(label).toHaveText(`Lesson deal: ${lesson}`);
    await expect(page.locator('.payout-change')).toHaveText(`${loss} less`);
    await expect(summary(page)).toHaveText(`The founders receive ${loss} less than with the lesson deal's terms.`);
    await expect(phrase(page)).toHaveClass('lit');
  }
  // Both get nothing here, so the words say so and no tick is drawn.
  await slider(page, 'Sale price').fill('3');
  await expect(summary(page)).toHaveText(
    `${PREFERENCES_USE_ALL} The founders receive the same as with the lesson deal's terms.`,
  );
  await expect(label).toHaveCount(0);
});

test('the sale price moves by $1M with a tap and by $0.5M with a key', async ({ page }) => {
  await open(page);
  const price = slider(page, 'Sale price');
  await button(page, 'Raise Sale price').click();
  await expect(price).toHaveValue('16');
  await price.focus();
  await page.keyboard.press('ArrowRight');
  await expect(price).toHaveValue('16.5');
  await button(page, 'Lower Sale price').click();
  await expect(price).toHaveValue('15.5');
  await price.fill('0.5');
  await button(page, 'Lower Sale price').click();
  await expect(price).toHaveValue('0');
  await price.fill('99.5');
  await button(page, 'Raise Sale price').click();
  await expect(price).toHaveValue('100');
});

test('a gain is drawn too, from the lesson deal up', async ({ page }) => {
  await open(page);
  await page.getByRole('checkbox', { name: 'No cap' }).check();
  await expect(page.locator('.payout-change')).toHaveText('about $0.2M more');
  await expect(page.locator('.payout-kept')).toBeVisible();
  await expect(page.locator('.tick-label')).toHaveText('Lesson deal: $7.66M');
});

test('printed ownership adds up to 100%', async ({ page }) => {
  await open(page);
  // Rounded one by one, these would add up to 100.01%.
  await slider(page, 'New option pool').fill('11');
  const shares = await page.locator('.sandbox-owns li > span').allTextContents();
  expect(shares).toHaveLength(4);
  expect(shares.reduce((sum, share) => sum + Math.round(parseFloat(share) * 100), 0)).toBe(10_000);
});

test('says when the cap is too high to matter', async ({ page }) => {
  await open(page);
  const cap = slider(page, 'SAFE valuation cap');
  // Under its slider, or on a computer beside the title of the contract.
  const note = page.locator('.frame-controls, .frame-paper').getByText(CAP_NOTE);
  await cap.fill('17');
  await expect(note).toHaveCount(0);
  await cap.fill('18');
  await expect(note).toBeVisible();
  await rest(page);
  await cap.fill('20');
  await expect(note).toBeVisible();
  await expect(summary(page)).toHaveText("The founders receive about $0.2M more than with the lesson deal's terms.");
  await page.getByRole('checkbox', { name: 'No cap' }).check();
  await expect(note).toHaveCount(0);
});

test('a change too small to print is still named', async ({ page }) => {
  await open(page);
  await choice(page, 'Everyone').check();
  await expect(amount(page)).toHaveText('$7.68M');
  await expect(summary(page)).toHaveText("The founders receive a little more than with the lesson deal's terms.");
  await expect(page.locator('.payout-change')).toHaveText('a little more');
});

test('without a pool, nobody can be asked to make room', async ({ page }, info) => {
  await open(page);
  const who = page.getByRole('group', { name: 'Who makes room for the pool' });
  await expect(choice(page, 'Everyone')).toBeEnabled();
  await slider(page, 'New option pool').fill('0');
  await expect(choice(page, 'Existing holders')).toBeDisabled();
  await expect(choice(page, 'Everyone')).toBeDisabled();
  // A computer says it on the line of the question. There the contract panel says the rest.
  await expect(who).toContainText(info.project.name === 'phone' ? 'There is no new pool, so nobody has to make room.' : 'No pool');
  await slider(page, 'New option pool').fill('5');
  await expect(choice(page, 'Everyone')).toBeEnabled();
  await expect(who).not.toContainText(/no (new )?pool/i);
});

test('Reset restores the lesson deal and clears the comparison', async ({ page }) => {
  await open(page);
  await slider(page, 'Sale price').fill('40');
  await page.getByRole('checkbox', { name: 'No cap' }).check();
  await slider(page, 'New option pool').fill('4');
  await choice(page, 'Everyone').check();
  await choice(page, '2x, double').check();
  await choice(page, 'Participating').check();
  await expect(page.locator('.tick-label')).toHaveCount(1);
  await button(page, 'Reset to the lesson deal').click();

  await expect(amount(page)).toHaveText('$7.66M');
  await expect(slider(page, 'Sale price')).toHaveValue('15');
  await expect(slider(page, 'SAFE valuation cap')).toHaveValue('8');
  await expect(page.getByRole('checkbox', { name: 'No cap' })).not.toBeChecked();
  await expect(slider(page, 'New option pool')).toHaveValue('10');
  for (const name of ['Existing holders', '1x, money back', 'Non-participating']) {
    await expect(choice(page, name)).toBeChecked();
  }
  await expect(phrase(page)).toHaveText('the greater of its 1x preference or its as-converted share');
  await expect(page.locator('.tick-label')).toHaveCount(0);
  await expect(page.locator('mark.lit')).toHaveCount(0);
  await expectStart(page);
  await expect(page.getByText(PRICE_NOTE)).toHaveCount(0);
});

test('a screen reader hears one short update for each settled change', async ({ page }) => {
  await open(page);
  const heard = await listen(page);

  expect(await heard()).toEqual([]);
  await choice(page, 'Participating').check();
  expect(await heard()).toEqual([
    "At a $15M sale, the founders receive $5.51M. That is about $2.1M less than with the lesson deal's terms.",
  ]);
  await slider(page, 'SAFE valuation cap').focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  const cap = await heard();
  expect(cap).toHaveLength(1);
  expect(cap[0]).toContain(CAP_NOTE);
  // The same outcome twice is still said twice.
  await button(page, 'Lower SAFE valuation cap').click();
  expect(await heard()).toHaveLength(1);
  await button(page, 'Raise SAFE valuation cap').click();
  expect(await heard()).toHaveLength(1);
  await slider(page, 'Sale price').fill('6');
  expect(await heard()).toEqual([`At a $6M sale, the founders receive $0.00M. ${PREFERENCES_USE_ALL}`]);
  await button(page, 'Reset to the lesson deal').click();
  expect(await heard()).toEqual([
    'At a $15M sale, the founders receive $7.66M. This is the deal from the lessons.',
  ]);
});

test('works by keyboard alone', async ({ page }) => {
  await open(page);
  await choice(page, 'Non-participating').focus();
  await page.keyboard.press('ArrowRight');
  await expect(amount(page)).toHaveText('$5.51M');
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveText('Reset to the lesson deal');
  await page.keyboard.press('Enter');
  await expect(amount(page)).toHaveText('$7.66M');
});

/** The top of each part, in the order it is read aloud. */
const parts = (page: Page) =>
  page.evaluate(() => {
    const names = { h1: 'title', '.frame-money': 'money', '.terms': 'terms', '.main-button': 'reset', '.frame-paper': 'contract', '.sandbox-owns': 'ownership' };
    return [...document.querySelectorAll(Object.keys(names).join())].map((el) => ({
      name: Object.entries(names).find(([selector]) => el.matches(selector))![1],
      top: el.getBoundingClientRect().top + scrollY,
    }));
  });

test('a phone leads with the money and the terms, read and tabbed in the order seen', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await open(page);
  const seen = await parts(page);
  expect(seen.map(({ name }) => name)).toEqual(['title', 'money', 'terms', 'reset', 'contract', 'ownership']);
  expect(seen.map(({ top }) => top)).toEqual(seen.map(({ top }) => top).sort((a, b) => a - b));
  // The first control is in the first view, with nothing scrolled.
  await expect(slider(page, 'Sale price')).toBeInViewport({ ratio: 1 });
  await expect(money(page).locator('.payout-list')).toBeInViewport({ ratio: 1 });

  const tops: number[] = [];
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    const top = await page.evaluate(() => {
      const el = document.activeElement!;
      return el === document.body ? null : el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2 + scrollY;
    });
    if (top === null) break;
    tops.push(top);
  }
  expect(tops.length).toBeGreaterThan(10);
  for (let i = 1; i < tops.length; i++) expect(tops[i]!, `stop ${i}`).toBeGreaterThan(tops[i - 1]! - 1);
});

test('wider windows keep the contract first, read in the order seen', async ({ page }, info) => {
  test.skip(info.project.name === 'phone');
  await open(page);
  const order = () => parts(page).then((all) => all.map(({ name }) => name));
  for (const size of [{ width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    await expect.poll(order).toEqual(['title', 'contract', 'money', 'ownership', 'terms', 'reset']);
  }
});

/** Fails if any of a part is outside the window or behind the terms, which stay at its foot. */
async function expectClear(page: Page, part: Locator, name: string) {
  await expect(part, name).toBeInViewport({ ratio: 1 });
  const bottom = await part.evaluate((el) => el.getBoundingClientRect().bottom);
  const dock = await page.locator('.frame-lower').evaluate((el) => el.getBoundingClientRect().top);
  expect(bottom, `${name} ends above the terms`).toBeLessThanOrEqual(dock);
}

for (const [width, height] of [[1024, 768], [1280, 720], [1440, 900], [1724, 964]] as const) {
  test(`at ${width} by ${height} every term and what it does is in the first view, under two equal halves`, async ({ page }, info) => {
    test.skip(info.project.name === 'phone');
    test.slow();
    await page.setViewportSize({ width, height });
    // Browsers draw the same letters at slightly different widths, so one more line may wrap.
    for (const spacing of ['0px', '0.2px']) {
      for (const [name, find, use] of [['nothing', null, null] as const, ...uses]) {
        await page.goto('about:blank');
        await open(page);
        await page.addStyleTag({ content: `* { letter-spacing: ${spacing} }` });
        if (find) await use(find(page));
        const at = `after ${name} at ${spacing}`;
        for (const [other, control] of uses) await expect(control(page), `${other} ${at}`).toBeInViewport({ ratio: 1 });
        await expect(button(page, 'Reset to the lesson deal'), at).toBeInViewport({ ratio: 1 });
        await expectClear(page, phrase(page), `phrase ${at}`);
        await expectClear(page, amount(page), `amount ${at}`);
        await expectClear(page, money(page).locator('.payout-list'), `amounts ${at}`);
        await expectClear(page, page.locator('.clause summary'), `full clause ${at}`);
        expect(await page.evaluate(() => scrollY)).toBe(0);
      }

      const { terms, paper, cash } = await page.evaluate(() => {
        const box = (part: string) => {
          const { left, right, top, bottom, width: wide } = document.querySelector(part)!.getBoundingClientRect();
          return { left, right, top, bottom, wide };
        };
        return { terms: box('.terms'), paper: box('.frame-paper'), cash: box('.frame-money') };
      });
      // The terms run the full width, and the two panels split it evenly.
      expect(terms.left).toBeCloseTo(paper.left, 0);
      expect(terms.right).toBeCloseTo(cash.right, 0);
      expect(paper.wide).toBeCloseTo(cash.wide, 0);
      expect(paper.top).toBeCloseTo(cash.top, 0);
      expect(paper.bottom).toBeCloseTo(cash.bottom, 0);
      // Two choices share a row, and no two controls touch.
      const [a, b] = await page.locator('.choices').last().locator('.choice').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()));
      expect(a!.top).toBe(b!.top);
      const resetTop = (await button(page, 'Reset to the lesson deal').boundingBox())!.y;
      expect(resetTop).toBeGreaterThanOrEqual(a!.bottom + 8);
    }
  });
}

test('on a common desktop window nothing is behind the terms, and nothing scrolls', async ({ page }, info) => {
  test.skip(info.project.name === 'phone');
  test.slow();
  for (const [width, height] of [[1024, 768], [1280, 720], [1440, 900], [1724, 964]] as const) {
    for (const [name, find, use] of uses) {
      await page.goto('about:blank');
      await page.setViewportSize({ width, height });
      await open(page);
      await use(find(page));
      for (const part of ['.frame-paper', '.frame-money']) await expectClear(page, page.locator(part), `${part} after ${name} at ${width}`);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), name).toBe(0);
      // Nor is anything hidden inside a panel, whatever was changed.
      const inside = await page.locator('.frame-panel').evaluateAll((all) => all.map((el) => el.scrollHeight - el.clientHeight));
      expect(Math.max(...inside), `${name} at ${width} by ${height}`).toBeLessThanOrEqual(1);
      await expect(page.getByRole('contentinfo')).toBeInViewport({ ratio: 1 });
    }
  }
});

test('the terms never move when a term is changed, and stay in view while the full clause is read', async ({ page }, info) => {
  test.skip(info.project.name === 'phone');
  test.slow();
  for (const size of [{ width: 1024, height: 768 }, { width: 1280, height: 720 }, { width: 1724, height: 964 }, { width: 1440, height: 1200 }, { width: 1024, height: 1366 }]) {
    await page.goto('about:blank');
    await page.setViewportSize(size);
    await open(page);
    const tops = () => page.locator('.field, .main-button').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)));
    const before = await tops();
    const at = `${size.width} by ${size.height}`;
    for (const [name, find, use] of uses) {
      await use(find(page));
      expect(await tops(), `${name} at ${at}`).toEqual(before);
    }
    // The whole clause can be read above them, down to its last line and the official form.
    await page.locator('.clause summary').click();
    const link = page.locator('.clause-source a');
    await link.focus();
    await expectClear(page, link, `official form at ${at}`);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), at).toBe(0);
    await page.locator('.frame-paper').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expectClear(page, page.locator('.frame-paper > p').last(), `last line at ${at}`);
    // The money stays, so its bar is beside the last words of the clause.
    await expectClear(page, money(page).locator('.payout-track'), `bar at ${at}`);
    for (const [name, find] of uses) await expect(find(page), `${name} at ${at}`).toBeInViewport({ ratio: 1 });
    // The page can end on a fraction of a pixel.
    await expect(page.getByRole('contentinfo')).toBeInViewport({ ratio: 0.95 });
  }
});

test('in a very low window the terms follow the panels, so they never cover them', async ({ page }, info) => {
  test.skip(info.project.name === 'phone');
  await page.setViewportSize({ width: 1280, height: 480 });
  await open(page);
  const [dock, panels] = await page.evaluate(() => ['.frame-lower', '.frame-panels'].map((part) => document.querySelector(part)!.getBoundingClientRect()));
  expect(dock!.top).toBeGreaterThanOrEqual(panels!.bottom);
});

test('turning the device keeps the terms and the focus', async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await choice(page, 'Participating').focus();
  await page.keyboard.press('Space');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(amount(page)).toHaveText('$5.51M');
  await expect(choice(page, 'Participating')).toBeFocused();
  // A tablet turned on its side moves the terms over the panels.
  for (const size of [{ width: 1024, height: 768 }, { width: 768, height: 1024 }]) {
    await page.setViewportSize(size);
    await expect(choice(page, 'Participating')).toBeFocused();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.frame-paper')).toHaveCount(1);
  await expect(amount(page)).toHaveText('$5.51M');
  await expect(choice(page, 'Participating')).toBeFocused();
});

test('on a phone the phrase is in view with each term, scrolled no further than needed', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  // The sale price has no phrase of its own.
  for (const [name, find, use] of uses.slice(1)) {
    await open(page);
    const control = find(page);
    await control.evaluate((el) => el.closest('.field-row, .choice, .check')!.scrollIntoView({ block: 'nearest' }));
    await use(control);
    // In the money panel while that is in view, and in the compact bar after that.
    const nearby = page.locator('.sandbox-phrase mark.lit, .frame-pinned.is-shown mark.lit');
    await expect(nearby.last(), name).toHaveText((await phrase(page).textContent())!);
    await expect(page.locator('.sandbox-phrase')).toContainText(LAST_CHANGE);
    // The compact bar cuts a long phrase short, on one line.
    await expect(nearby.last(), name).toBeInViewport({ ratio: 0.8 });
    await page.goto('about:blank');
  }
});

test('on a phone the compact bar stays in view with each control and names the change', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  for (const height of [740, 640]) {
    await page.setViewportSize({ width: 360, height });
    for (const [name, find, use] of uses) {
      await open(page);
      const control = find(page);
      await control.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await use(control);
      await expect(pinned(page), name).toBeInViewport({ ratio: 1 });
      await expect(pinned(page).locator('.payout-amount')).toHaveText((await amount(page).textContent())!);
      if (name === 'sale price') {
        // Not a term, so nothing lights up, and the terms are still the lesson deal's.
        await expect(pinned(page).locator('mark')).toHaveCount(0);
        await expect(pinned(page).locator('.payout-of')).toHaveText('of $30M');
      } else {
        await expect(pinned(page).locator('mark.lit')).toHaveText((await phrase(page).textContent())!);
        await expect(pinned(page).locator('.payout-of')).toHaveText('Lesson deal: $7.66M');
      }
      const bar = (await pinned(page).boundingBox())!;
      expect((await control.boundingBox())!.y, name).toBeGreaterThan(bar.y + bar.height);
      await page.goto('about:blank');
    }
    // The comparison stays on the line of the amount, also when both have four digits.
    await open(page);
    await choice(page, 'Participating').check();
    const short = (await page.locator('.frame-pinned').boundingBox())!.height;
    await slider(page, 'Sale price').fill('40');
    await expect(page.locator('.frame-pinned .payout-of')).toHaveText('Lesson deal: $24.50M');
    expect((await page.locator('.frame-pinned').boundingBox())!.height).toBe(short);
    await page.goto('about:blank');

    await open(page);
    await slider(page, 'Sale price').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await slider(page, 'Sale price').fill('3');
    await expect(pinned(page)).toContainText(PREFERENCES_USE_ALL);
    await page.goto('about:blank');
  }
});

test('a control stays under the finger when the panels above it change height', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await open(page);
  const heights = new Set<number>();
  for (const [name, find, use] of uses) {
    const control = find(page);
    await control.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const before = (await control.boundingBox())!.y;
    await use(control);
    await page.waitForTimeout(50);
    expect(Math.abs((await control.boundingBox())!.y - before), name).toBeLessThan(2);
    heights.add((await money(page).boundingBox())!.height);
  }
  // Otherwise the check above proves nothing.
  expect(heights.size).toBeGreaterThan(1);
});

for (const [width, height] of [[768, 1024], [1024, 768], [1280, 720], [1440, 900]] as const) {
  test(`the phrase, the amount and the control in use share one view at ${width} by ${height}`, async ({ page }, info) => {
    test.skip(info.project.name === 'phone');
    await page.setViewportSize({ width, height });
    await open(page);
    for (const [name, find, use] of uses) {
      const control = find(page);
      // Only as far as it takes to reach the control.
      await control.evaluate((el) => el.closest('.field-row, .choice, .check')!.scrollIntoView({ block: 'nearest' }));
      await use(control);
      await expect(control, name).toBeInViewport({ ratio: 1 });
      await expect(phrase(page), name).toBeInViewport({ ratio: 1 });
      await expect(amount(page), name).toBeInViewport({ ratio: 1 });
      await expect(money(page).locator('.payout-track'), name).toBeInViewport({ ratio: 1 });
      // Back to how the page opens, without loading it again.
      await button(page, 'Reset to the lesson deal').click();
      await expect(summary(page)).toHaveText('This is the deal from the lessons.');
      await expect(page.locator('mark.lit')).toHaveCount(0);
      await page.evaluate(() => scrollTo(0, 0));
    }
  });
}

test('fits a window 160 px wide', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'sets its own window size, so once is enough');
  await page.setViewportSize({ width: 160, height: 640 });
  await open(page);
  const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await sideways()).toBeLessThanOrEqual(0);
  for (const [name, find, use] of uses) {
    await use(find(page));
    expect(await sideways(), name).toBeLessThanOrEqual(0);
  }
});

test('has no access problems, overflow, small targets or outside requests', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('request', (request) => {
    if (new URL(request.url()).hostname !== 'localhost') problems.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.getByRole('contentinfo')).toHaveText('A teaching example with a made-up company. Not legal advice.');

  const states: (() => Promise<void>)[] = [
    async () => {},
    () => choice(page, 'Participating').check(),
    () => slider(page, 'SAFE valuation cap').fill('20'),
    () => slider(page, 'New option pool').fill('0'),
    () => slider(page, 'Sale price').fill('3'),
    () => slider(page, 'Sale price').fill('100'),
  ];
  const size = page.viewportSize()!;
  for (const [i, change] of states.entries()) {
    await change();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${i} ${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);

    const small = await page.evaluate(() =>
      [...document.querySelectorAll('#app :is(button, a, summary, label.choice, label.check, input[type="range"])')]
        .filter((el) => el.getClientRects().length > 0)
        .filter((el) => el.getBoundingClientRect().height < 44 || el.getBoundingClientRect().width < 44)
        .map((el) => el.outerHTML.slice(0, 100)),
    );
    expect(small).toEqual([]);

    await page.setViewportSize({ width: 320, height: 640 });
    for (const text of ['100%', '200%']) {
      await page.evaluate((value) => (document.documentElement.style.fontSize = value), text);
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        const over = [...document.querySelectorAll('#app *')]
          .filter((el) => !el.closest('.sr-only, .payout-cause') && el.getBoundingClientRect().right > limit + 0.5)
          .map((el) => el.outerHTML.slice(0, 100));
        return document.documentElement.scrollWidth > limit ? ['page scrolls sideways', ...over] : over;
      });
      expect(wide, `state ${i} at ${text}`).toEqual([]);
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ''));
    await page.setViewportSize(size);
  }
  expect(problems).toEqual([]);
});
