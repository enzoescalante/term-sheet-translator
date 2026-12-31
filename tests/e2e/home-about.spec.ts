import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { payout } from '../../src/deal/payout.ts';
import { LESSON_DEAL } from '../../src/deal/types.ts';

const words = JSON.parse(readFileSync(new URL('../../content/words.json', import.meta.url), 'utf8'));
const without = payout(LESSON_DEAL).usdM.founders;
const withPhrase = payout({ ...LESSON_DEAL, participating: true }).usdM.founders;

const amount = (page: Page) => page.locator('.payout-amount');
const fill = (page: Page) => page.locator('.payout-fill');
const option = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });

async function open(page: Page, hash = '#/') {
  // A fresh load every time: going to the address it already shows would only resize the old page.
  await page.goto('about:blank');
  await page.goto(`/${hash}`);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Opens one part of About. A computer shows one at a time, a phone all of them under each other. */
async function choosePart(page: Page, title: string) {
  if (page.viewportSize()!.width >= 1024) await page.getByRole('tab', { name: title }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

/** How much of its track the founders' bar fills, once it has stopped moving. */
async function filled(page: Page, expected: number) {
  await expect
    .poll(() => fill(page).evaluate((el) => el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width))
    .toBeCloseTo(expected / LESSON_DEAL.salePriceM, 2);
}

test.describe('home', () => {
  test('the headline figure is the one the math gives', async ({ page }) => {
    await open(page);
    await expect(page.locator('h1')).toHaveText(`One phrase costs these founders about $${(without - withPhrase).toFixed(1)}M.`);
  });

  test('opens on the version that costs the founders, with the loss drawn', async ({ page }) => {
    await open(page);
    await expect(option(page, 'Participating')).toBeChecked();
    await expect(page.locator('.clause-excerpt mark.lit')).toHaveText('also shares in what remains');
    await expect(amount(page)).toHaveText('$5.51M');
    await expect(page.locator('.payout-change')).toHaveText('about $2.1M less');
    await expect(page.locator('.payout-gap')).toBeVisible();
    await expect(page.locator('.tick-label')).toHaveText('Non-participating: $7.66M');
    await expect(page.locator('.frame-takeaway')).toContainText('then also share in whatever is left');
    await filled(page, withPhrase);
  });

  test('the switch changes the phrase, the bar and the plain words, and back', async ({ page }) => {
    await open(page);
    await option(page, 'Non-participating').click();
    await expect(page.locator('.clause-excerpt mark.lit')).toHaveText(
      'the greater of its 1x preference or its as-converted share',
    );
    await expect(amount(page)).toHaveText('$7.66M');
    await expect(page.locator('.payout-change')).toHaveCount(0);
    await expect(page.locator('.tick-label')).toHaveText('Participating: $5.51M');
    await expect(page.locator('.frame-takeaway')).toContainText('whichever is more');
    await filled(page, without);

    await option(page, 'Non-participating').focus();
    await page.keyboard.press('ArrowRight');
    await expect(option(page, 'Participating')).toBeChecked();
    await expect(amount(page)).toHaveText('$5.51M');
    await filled(page, withPhrase);
  });

  test('has one main button, and it opens lesson 1', async ({ page }) => {
    await open(page);
    await expect(page.locator('.main-button')).toHaveCount(1);
    await expect(page.locator('.main-button')).toHaveText('Start lesson 1');
    await page.locator('.main-button').click();
    await expect(page).toHaveURL(/#\/lesson\/1\/guess$/);
  });

  test('says what each lesson covers, and links to the sandbox and About', async ({ page }) => {
    await open(page);
    // The clause card has its own link to the official form.
    const links = await page
      .locator('#app a:not(.clause a)')
      .evaluateAll((all) => all.map((a) => a.getAttribute('href')));
    expect(links).toEqual(['#/lesson/1/guess', '#/lesson/2/guess', '#/lesson/3/guess', '#/sandbox', '#/about']);
  });

  test('shows the picture in the first view, in reading order', async ({ page }, info) => {
    await open(page);
    const parts = ['h1', '.main-button', '.home-switch', '.clause-excerpt mark.lit', '.payout-amount'];
    if (info.project.name === 'desktop') parts.push('.payout-track', '.frame-takeaway');
    for (const part of parts) await expect(page.locator(part), part).toBeInViewport({ ratio: 1 });

    if (info.project.name === 'phone') {
      const tops = await page.evaluate(() =>
        ['h1', '.frame-intro p', '.main-button', '.home-switch', '.clause-excerpt mark', '.payout-amount'].map(
          (part) => document.querySelector(part)!.getBoundingClientRect().top,
        ),
      );
      expect(tops).toEqual([...tops].sort((a, b) => a - b));
      // The next step stays in view however much of the window the browser's own bars take.
      expect(tops[2]).toBeLessThanOrEqual(260);
      const { y, height } = (await amount(page).boundingBox())!;
      expect(y + height).toBeLessThanOrEqual(740);
    }
  });

  test('the phrase leads to its full clause and official form on every screen', async ({ page }, info) => {
    await open(page);
    for (const name of ['Participating', 'Non-participating']) {
      await option(page, name).click();
      await expect(page.locator('.clause summary')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.payout-track')).toBeInViewport({ ratio: 1 });
    }
    await page.locator('.clause summary').click();
    const { official } = words.clauses.find((clause: { id: string }) => clause.id === 'participation');
    const source = page.locator('.clause-source');
    await expect(source.getByRole('link', { name: official.name })).toBeVisible();
    await expect(source.getByRole('link')).toHaveAttribute('href', official.url);
    await expect(source).toContainText(/checked \w+ \d+, \d{4}/);
    if (info.project.name === 'desktop') {
      // One line there, so the whole sentence has to be short enough to read as one.
      expect(await page.locator('.frame-intro p').evaluate((el) => el.textContent!.length)).toBeLessThanOrEqual(62);
    }
  });

  test('nothing jumps when the switch is used', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop');
    for (const width of [360, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const tops = () =>
        page.evaluate(() =>
          ['.payout-amount', '.payout-track', '.payout-split', '.main-button', '.home-lessons'].map((part) =>
            Math.round(document.querySelector(part)!.getBoundingClientRect().top),
          ),
        );
      const before = await tops();
      await option(page, 'Non-participating').click();
      await expect(amount(page)).toHaveText('$7.66M');
      expect(await tops(), `at ${width}`).toEqual(before);
    }
  });
});

test('the switch looks like a pair of choices, and every part of each one takes a tap', async ({ page }, info) => {
  await open(page);
  for (const name of ['Non-participating', 'Participating']) {
    const other = name === 'Participating' ? 'Non-participating' : 'Participating';
    const label = page.locator('.home-options label').filter({ has: option(page, name) });
    const { width, height } = (await label.boundingBox())!;
    for (const [x, y] of [[2, 2], [width - 3, 2], [2, height - 3], [width - 3, height - 3], [width / 2, height / 2]] as const) {
      await option(page, other).check();
      await page.mouse.move(0, 0);
      await label.click({ position: { x, y } });
      await expect(option(page, name), `${name} at ${Math.round(x)}, ${Math.round(y)}`).toBeChecked();
    }
  }
  for (const width of info.project.name === 'phone' ? [360, 390] : [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const tops = await page.locator('.home-options label').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
    expect(tops[0], `one row at ${width}`).toBe(tops[1]);
  }
  // A dot in a ring, as on the choices in the sandbox.
  const dots = page.locator('.home-dot');
  await expect(dots).toHaveCount(2);
  for (const dot of await dots.all()) expect((await dot.boundingBox())!.width).toBeGreaterThanOrEqual(14);
});

test('the chosen side of the switch stands out in forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await open(page);
  const colors = await page
    .locator('.home-switch label')
    .evaluateAll((labels) => labels.map((label) => getComputedStyle(label).backgroundColor));
  expect(colors[0]).not.toBe(colors[1]);
});

test.describe('about', () => {
  test('lists what the numbers leave out and what they assume', async ({ page }) => {
    await open(page, '#/about');
    const main = page.locator('main');
    for (const item of [
      'Debt', 'Deal fees', 'Dividends', 'Escrow', 'Exercise price', 'SAFE discounts', 'A pool before the round', 'Capped participation',
    ]) {
      await expect(main.locator('li strong').getByText(item, { exact: true })).toBeVisible();
    }
    for (const item of [...words.about.leftOut, ...words.about.assumptions]) await expect(main).toContainText(item);
    await expect(main).toContainText('The whole pool is treated as granted');
    await expect(main).toContainText('Real ungranted options usually receive nothing.');
  });

  test('links each clause to its official form, with the date it was checked', async ({ page }) => {
    await open(page, '#/about');
    await choosePart(page, 'The official forms');
    const rows = page.locator('.about-forms > *');
    await expect(rows).toHaveCount(words.clauses.length);
    for (const [i, clause] of words.clauses.entries()) {
      await expect(rows.nth(i).getByRole('link', { name: clause.official.name })).toHaveAttribute('href', clause.official.url);
      const date = new Date(`${clause.checkedOn}T12:00:00Z`);
      await expect(rows.nth(i)).toContainText(String(date.getUTCFullYear()));
      await expect(rows.nth(i)).toContainText(new RegExp(`\\b${date.getUTCDate()}\\b`));
    }
  });

  test('says how the math was checked, the license, and where to report a mistake', async ({ page }) => {
    await open(page, '#/about');
    const main = page.locator('main');
    await expect(main).toContainText('Python');
    await expect(main).toContainText('607,824 deals');
    await expect(main).toContainText('Apache 2.0');
    await expect(main).toContainText('CC BY-NC-SA 4.0');
    await choosePart(page, 'Report a mistake');
    const report = page.getByRole('link', { name: 'Open an issue on GitHub' });
    await expect(report).toHaveAttribute('href', /^https:\/\/github\.com\/[\w-]+\/term-sheet-translator\/issues$/);
  });

  test('leads back home and on to lesson 1', async ({ page }) => {
    await open(page, '#/about');
    await expect(page.locator('.main-button')).toHaveCount(1);
    await page.getByRole('link', { name: 'Home', exact: true }).click();
    await expect(page.locator('h1')).toContainText('One phrase costs these founders');
    await page.goBack();
    await page.locator('.main-button').click();
    await expect(page).toHaveURL(/#\/lesson\/1\/guess$/);
  });
});

for (const [name, hash] of [
  ['home', '#/'],
  ['about', '#/about'],
] as const) {
  test(`${name} is accessible, fits small screens and asks no other site for anything`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type())) problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('request', (request) => {
      if (new URL(request.url()).hostname !== 'localhost') problems.push(request.url());
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, hash);
    await expect(page.locator('#app')).not.toContainText(/NaN|undefined|Invalid|\{/);

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);

    const small = await page.evaluate(() =>
      [...document.querySelectorAll('#app :is(button, a, summary, input)')]
        .filter((el) => el.getClientRects().length > 0)
        .filter((el) => el.getBoundingClientRect().height < 44 || el.getBoundingClientRect().width < 44)
        .map((el) => el.outerHTML.slice(0, 100)),
    );
    expect(small).toEqual([]);

    await page.setViewportSize({ width: 320, height: 640 });
    for (const text of ['100%', '200%']) {
      await page.evaluate((value) => (document.documentElement.style.fontSize = value), text);
      // A narrow window gets another layout, a moment after it turns narrow.
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), text)
        .toBeLessThanOrEqual(0);
    }
    expect(problems).toEqual([]);
  });
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a plain message says the page needs it', async ({ page }) => {
    await page.goto('/');
    // getByText never looks inside noscript.
    await expect(page.locator('noscript p')).toBeVisible();
    await expect(page.locator('noscript p')).toContainText('This page needs JavaScript');
  });
});
