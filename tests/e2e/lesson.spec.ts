import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { listen } from './listen.ts';

const amount = (page: Page) => page.locator('.payout-asks');
const takeaway = (page: Page) => page.locator('.frame-takeaway');
const slider = (page: Page) => page.getByRole('slider');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function open(page: Page, step = 'guess', id = 3) {
  await page.goto(`/#/lesson/${id}/${step}`);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function guess(page: Page, value: number) {
  await slider(page).fill(String(value));
  await press(page, 'Check my guess');
  await expect(page).toHaveURL(/reveal$/);
}

test.describe('the payout lesson', () => {
  test('starts with the known version, its number and its wording', async ({ page }) => {
    await open(page);
    await expect(amount(page)).toContainText('$7.66M');
    await expect(page.locator('main')).toContainText('The founders receive $7.66M.');
    await expect(page.locator('.clause-excerpt mark')).toHaveText('the greater of its 1x preference or its as-converted share');
    await expect(page.locator('mark.lit')).toHaveCount(0);
    await expect(page.getByText('From the charter, a company document')).toBeVisible();
    await expect(page.getByText('An as-converted share is what an investor would get')).toBeVisible();
    await expect(page.locator('.tick-label')).toHaveCount(0);
    // The answer stays hidden until the visitor asks for it.
    await expect(page.locator('#app')).not.toContainText('5.51');
  });

  test('shows the answer, the ticks and the lit phrase after a guess', async ({ page }) => {
    await open(page);
    await guess(page, 9);
    await expect(amount(page)).toContainText('$5.51M');
    await expect(page.locator('.tick-label')).toHaveText(['Before: $7.66M', 'Your guess: $9.00M']);
    await expect(page.locator('.clause-excerpt mark.lit')).toHaveText('also shares in what remains');
    await expect(takeaway(page)).toContainText('costs these founders about $2.1M.');
    await expect(page.locator('#app')).toContainText('Your guess was $3.49M too high.');
    await expect(page.locator('.payout-change')).toHaveText('about $2.1M less');
    await expect(page.locator('#app')).not.toContainText('2.14');
    await expect(page.locator('.clause-excerpt')).toContainText('Highlighted phrase: also shares in what remains');
    await expect(page.locator('#app')).not.toContainText(/wrong/i);
  });

  test('says how the guess landed', async ({ page }) => {
    for (const [value, words] of [
      [5.5, 'You got it'],
      [5.75, 'You got it'],
      [5.25, 'Your guess was $0.26M too low.'],
      [0, 'Your guess was $5.51M too low.'],
      [15, 'Your guess was $9.49M too high.'],
    ] as const) {
      await open(page);
      await guess(page, value);
      await expect(page.locator('#app')).toContainText(words);
      await page.goto('about:blank');
    }
  });

  test('works without a guess', async ({ page }) => {
    await open(page);
    await press(page, "I'm not sure, show me");
    await expect(amount(page)).toContainText('$5.51M');
    await expect(takeaway(page)).toHaveText('The phrase "also shares in what remains" costs these founders about $2.1M.');
    await expect(page.locator('.tick-label')).toHaveText(['Before: $7.66M']);
  });

  test('a slider nobody moved is not a guess', async ({ page }) => {
    for (const id of [1, 2, 3]) {
      await open(page, 'guess', id);
      await press(page, 'Check my guess');
      await expect(page).toHaveURL(/reveal$/);
      await expect(page.locator('.tick-label')).toHaveText([/^Before: /]);
      await expect(page.locator('#app')).not.toContainText('Your guess');
      // Going back and asking for the answer again does not turn it into one.
      await page.goBack();
      await press(page, "I'm not sure, show me");
      await page.goBack();
      await press(page, 'Check my guess');
      await expect(page.locator('#app')).not.toContainText('Your guess');
      await page.goto('about:blank');
    }
  });

  test('a slider moved and put back is a guess', async ({ page }) => {
    await open(page, 'guess', 1);
    await page.getByRole('button', { name: 'Raise the guess' }).click();
    await page.getByRole('button', { name: 'Lower the guess' }).click();
    await expect(slider(page)).toHaveValue('4');
    await press(page, 'Check my guess');
    await expect(page.locator('#app')).toContainText('Your guess was 6 points too low.');
    await expect(page.locator('.tick-label')).toHaveCount(2);
  });

  test('explains why, then leads to the sandbox', async ({ page }) => {
    await open(page);
    await guess(page, 9);
    await expect(page.getByText('First, the investors get back the $6M they paid in.')).toHaveCount(0);
    await press(page, 'See why');
    await expect(page.locator('.frame-paper')).toContainText('First, the investors get back the $6M they paid in.');
    await expect(page.locator('.frame-paper')).toContainText('That leaves $9M of the $15M.');
    await expect(page.locator('.frame-paper')).toContainText("the founders' 61.25% is $5.51M");
    // The line under the panels has been read by now.
    await expect(takeaway(page)).toHaveCount(0);
    await expect(page.locator('.clause-excerpt mark.lit')).toBeVisible();
    await press(page, 'Change the deal yourself');
    await expect(page).toHaveURL(/#\/sandbox$/);
  });

  test('Back returns to the earlier step with the guess kept', async ({ page }) => {
    await open(page);
    await guess(page, 9);
    await press(page, 'See why');
    await expect(page).toHaveURL(/why$/);
    await page.goBack();
    await expect(page).toHaveURL(/reveal$/);
    await expect(page.locator('.tick-label').last()).toHaveText('Your guess: $9.00M');
    await page.goBack();
    await expect(page).toHaveURL(/guess$/);
    await expect(slider(page)).toHaveValue('9');
    await expect(amount(page)).toContainText('$7.66M');
  });

  test('a guess taken back leaves no tick', async ({ page }) => {
    await open(page);
    await guess(page, 9);
    await page.goBack();
    await press(page, "I'm not sure, show me");
    await expect(page.locator('.tick-label')).toHaveText(['Before: $7.66M']);
  });

  test('keeps the guess in memory only', async ({ page, context }) => {
    await open(page);
    await guess(page, 9);
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
    expect(await context.cookies()).toEqual([]);
    expect(new URL(page.url()).hash).toBe('#/lesson/3/reveal');
    await page.reload();
    await expect(amount(page)).toContainText('$5.51M');
    await expect(page.locator('.tick-label')).toHaveText(['Before: $7.66M']);
  });

  test('moves focus with each step, so Tab goes on from there', async ({ page }, info) => {
    await open(page);
    await slider(page).focus();
    await page.keyboard.press('ArrowRight');
    await page.getByRole('button', { name: 'Check my guess', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toContainText('Your guess was $2.49M too high.');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveText('See why');
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toHaveText('Why it changed');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveText('Change the deal yourself');
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toHaveText('Sandbox');
  });

  test('puts the paper and the money in one view', async ({ page }, info) => {
    await open(page);
    // Read the full clause and the word list first. Neither may push the money away at the reveal.
    await page.locator('.clause summary').click();
    await expect(page.locator('.clause summary')).toHaveText(/Hide the full clause/, { useInnerText: true });
    await page.locator('.lesson-words summary').click();
    await expect(page.locator('.lesson-words dl')).toBeVisible();
    const top = await page.evaluate(() => scrollY);
    await guess(page, 9);
    await expect(page.locator('details[open]')).toHaveCount(0);
    await expect(page.locator('mark.lit').first()).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.payout-amount')).toBeInViewport({ ratio: 1 });
    if (info.project.name === 'phone') {
      // The contract panel starts right under the top row, which stays.
      const gap = await page.evaluate(() => {
        const box = (part: string) => document.querySelector(part)!.getBoundingClientRect();
        return box('.frame-paper').top - box('.frame-top').bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(8);
      await press(page, 'See why');
      await expect(page.getByText('First, the investors get back the $6M they paid in.')).toBeInViewport({ ratio: 1 });
    } else {
      expect(top).toBe(0);
    }
  });

  test('leaves room for browser bars around the reveal on a phone', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone');
    for (const id of [1, 2, 3]) {
      await open(page, 'guess', id);
      const plain = page.locator('.lesson-plain');
      await expect(plain).toBeVisible();
      await press(page, 'Check my guess');
      await expect(plain).toBeHidden();
      await expect(page.locator('mark.lit').first()).toBeInViewport({ ratio: 1 });
      const bottom = await page.locator('.payout-track').evaluate((el) => el.getBoundingClientRect().bottom);
      expect(bottom, `lesson ${id}`).toBeLessThanOrEqual(640);
      await page.goto('about:blank');
    }
  });

  test('fits the question in the first view of a tablet and a desktop window', async ({ page }, info) => {
    test.skip(info.project.name === 'phone');
    for (const id of [1, 2, 3]) {
      await open(page, 'guess', id);
      await page.setViewportSize({ width: 768, height: 1024 });
      await expect(slider(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.main-button')).toBeInViewport({ ratio: 1 });

      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(page.locator('h1')).toBeInViewport({ ratio: 1 });
      await expect(slider(page)).toBeInViewport({ ratio: 1 });
      // The words fit. A pixel of the tap area below them may not.
      await expect(page.getByRole('button', { name: "I'm not sure, show me" })).toBeInViewport({ ratio: 0.95 });
      await expect(page.locator('.main-button')).toBeInViewport({ ratio: 1 });
    }
  });

  test('fits the question in the first view of a laptop, with no empty room above it', async ({ page }, info) => {
    test.skip(info.project.name === 'phone');
    test.slow();
    // Browsers draw the same letters at slightly different widths, so one more line may wrap.
    for (const [height, spacing] of [[800, '0px'], [800, '0.2px'], [720, '0px'], [720, '0.2px']] as const) {
      await page.setViewportSize({ width: 1280, height });
      for (const id of [1, 2, 3]) {
        await page.goto('about:blank');
        await open(page, 'guess', id);
        await page.addStyleTag({ content: `* { letter-spacing: ${spacing} }` });
        await expect(slider(page), `lesson ${id} at ${height}`).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.main-button'), `lesson ${id} at ${height}`).toBeInViewport({ ratio: 1 });
        // The words fit. A little of the tap area below them may not.
        await expect(page.getByRole('button', { name: "I'm not sure, show me" })).toBeInViewport({ ratio: 0.75 });
        // The panels are as tall as the fuller of the two, and no taller.
        const spare = await page.locator('.frame-panel').evaluateAll((all) =>
          all.map((el) => {
            const inside = el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(el).paddingBottom);
            return inside - Math.max(...[...el.children].map((child) => child.getBoundingClientRect().bottom));
          }),
        );
        expect(Math.min(...spare), `lesson ${id} at ${height}: ${spare}`).toBeLessThanOrEqual(2);
      }
    }
  });

  test('keeps the main button in one place on wider windows', async ({ page }, info) => {
    test.skip(info.project.name === 'phone');
    for (const size of [
      { width: 768, height: 1024 },
      { width: 1024, height: 1366 },
      { width: 1280, height: 900 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(size);
      for (const id of [1, 2, 3]) {
        const tops: number[] = [];
        // The question has no room kept for the steps after it, so its button may sit higher.
        for (const step of ['reveal', 'why']) {
          await open(page, step, id);
          const box = await page.locator('.main-button').boundingBox();
          expect(box!.y + box!.height, `${step} at ${size.width}`).toBeLessThanOrEqual(size.height);
          tops.push(box!.y);
        }
        expect(Math.max(...tops) - Math.min(...tops), `lesson ${id} at ${size.width}: ${tops}`).toBeLessThan(1);
      }
    }
  });
});

test('keeps the main button in one place when letters are drawn a little wider or narrower', async ({ page }, info) => {
  test.skip(info.project.name === 'phone');
  test.slow();
  for (const width of [768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 1024 });
    for (const id of [1, 2, 3]) {
      for (const spacing of ['-0.2px', '0.2px']) {
        const tops: number[] = [];
        for (const step of ['reveal', 'why']) {
          await open(page, step, id);
          await page.addStyleTag({ content: `* { letter-spacing: ${spacing} }` });
          tops.push((await page.locator('.main-button').boundingBox())!.y);
          await page.goto('about:blank');
        }
        expect(Math.max(...tops) - Math.min(...tops), `lesson ${id} at ${width}, ${spacing}: ${tops}`).toBeLessThan(1);
      }
    }
  }
});

for (const id of [1, 2, 3]) {
  test(`lesson ${id} works at every step`, async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type())) problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('request', (request) => {
      if (new URL(request.url()).hostname !== 'localhost') problems.push(request.url());
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    for (const step of ['guess', 'reveal', 'why']) {
      await open(page, step, id);
      await expect(page.locator('.frame-progress')).toHaveText(`Lesson ${id} of 3`);
      await expect(page.getByRole('link', { name: 'Term Sheet Translator', exact: true })).toHaveAttribute('href', '#/');
      await expect(page).toHaveTitle(new RegExp(`Lesson ${id} of 3 . Term Sheet Translator$`));
      await expect(page.getByRole('contentinfo')).toHaveText(
        'A teaching example with a made-up company. Not legal advice.',
      );
      await expect(page.locator('#app')).not.toContainText(/NaN|undefined|\{/);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);

      const small = await page.evaluate(() =>
        [...document.querySelectorAll('#app :is(button, a, summary, input)')]
          .filter((el) => el.getClientRects().length > 0)
          .filter((el) => el.getBoundingClientRect().height < 44 || el.getBoundingClientRect().width < 44)
          .map((el) => el.outerHTML.slice(0, 100)),
      );
      expect(small).toEqual([]);

      const size = page.viewportSize()!;
      await page.setViewportSize({ width: 320, height: 640 });
      for (const text of ['100%', '200%']) {
        await page.evaluate((value) => (document.documentElement.style.fontSize = value), text);
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(over, `${step} at ${text}`).toBeLessThanOrEqual(0);
      }
      await page.evaluate(() => (document.documentElement.style.fontSize = ''));
      await page.setViewportSize(size);
    }
    expect(problems).toEqual([]);
  });
}

test('lessons 1 and 2 show ownership and lead on', async ({ page }) => {
  await open(page, 'guess', 1);
  await expect(amount(page)).toContainText('4%');
  await guess(page, 10);
  await expect(amount(page)).toContainText('10%');
  await expect(page.locator('#app')).toContainText('You got it');
  await press(page, 'See why');
  await press(page, 'Next: the option pool');
  await expect(page).toHaveURL(/lesson\/2\/guess$/);
  await expect(page.locator(':focus')).toHaveText('The option pool');
  expect(await page.evaluate(() => scrollY)).toBe(0);

  await expect(amount(page)).toContainText('70%');
  await guess(page, 65);
  await expect(amount(page)).toContainText('61.25%');
  await expect(page.locator('#app')).toContainText('Your guess was 3.75 points too high.');
  await expect(page.locator('.payout-change')).toHaveText('8.75 points less');
  await expect(page.locator('.tick-label')).toHaveText(['Before: 70%', 'Your guess: 65%']);
});

const REVEALED = {
  1: 'SAFE investor 10% of the company, 6 points more',
  2: 'Founders 61.25% of the company, 8.75 points less',
  3: 'Founders $5.51M of $15M, about $2.1M less',
} as const;

for (const id of [1, 2, 3] as const) {
  test(`the reveal of lesson ${id} is announced once, however it is reached`, async ({ page }, info) => {
    for (const width of info.project.name === 'phone' ? [360] : [768, 1440]) {
      await page.setViewportSize({ width, height: width === 360 ? 740 : 1024 });
      await open(page, 'guess', id);
      const heard = await listen(page);
      for (const way of ['Check my guess', "I'm not sure, show me"]) {
        await press(page, way);
        expect(await heard(), `${way} at ${width}`).toEqual([REVEALED[id]]);
        // No other step has a new amount to tell.
        await press(page, 'See why');
        expect(await heard()).toEqual([]);
        await page.goBack();
        await page.goBack();
        await expect(page).toHaveURL(/guess$/);
        expect(await heard()).toEqual([]);
      }
      await page.goto('about:blank');
    }
  });
}

test.describe('on a phone', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'phone'));

  test('the top row never covers a control reached with the Tab key', async ({ page }) => {
    for (const id of [1, 2, 3]) {
      for (const step of ['guess', 'reveal', 'why']) {
        await open(page, step, id);
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await page.getByRole('contentinfo').click();
        for (let n = 0; n < 12; n++) {
          await page.keyboard.press('Shift+Tab');
          const covered = await page.evaluate(() => {
            const el = document.activeElement!;
            const row = document.querySelector('.frame-top')!;
            if (el === document.body || row.contains(el)) return null;
            return el.getBoundingClientRect().top < row.getBoundingClientRect().bottom ? el.outerHTML.slice(0, 80) : null;
          });
          expect(covered, `lesson ${id} ${step}`).toBeNull();
        }
        await page.goto('about:blank');
      }
    }
  });

  test('focus is in view after the reveal with text at twice the size', async ({ page }) => {
    for (const id of [1, 2, 3]) {
      await open(page, 'guess', id);
      await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      await press(page, 'Check my guess');
      await expect(page.locator(':focus')).toHaveText('The money');
      await expect(page.locator(':focus')).toBeInViewport({ ratio: 1 });
      await page.goto('about:blank');
    }
  });

  /** Edges in the window, from the top. */
  const edges = (page: Page, part: string) =>
    page.locator(part).first().evaluate((el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return { top, bottom };
    });

  for (const id of [1, 2, 3]) {
    test(`lesson ${id} keeps the top row, the focus, the phrase, the amount and the bar in one view`, async ({ page }) => {
      for (const way of ['Check my guess', "I'm not sure, show me"]) {
        await open(page, 'guess', id);
        await press(page, way);
        await expect(page.locator(':focus')).toHaveText('The money');
        const row = await edges(page, '.frame-top');
        expect(row.top).toBe(0);
        for (const part of [':focus', 'mark.lit', '.payout-amount', '.payout-track']) {
          const { top, bottom } = await edges(page, part);
          expect(top, `${part} after ${way}`).toBeGreaterThanOrEqual(row.bottom);
          expect(bottom, `${part} after ${way}`).toBeLessThanOrEqual(640);
        }
        await press(page, 'See why');
        await expect(page.locator(':focus')).toHaveText('Why it changed');
        await expect(page.locator(':focus')).toBeInViewport({ ratio: 1 });
        await page.goto('about:blank');
      }
    });
  }

  test('the top row stays at every step and never covers the focused control', async ({ page }) => {
    for (const step of ['guess', 'reveal', 'why']) {
      await open(page, step);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await expect(page.getByText('Lesson 3 of 3', { exact: true })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('link', { name: 'Skip to sandbox' })).toBeInViewport({ ratio: 1 });
      await page.locator('.lesson-not-sure, .main-button').last().focus();
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('Shift+Tab');
        const seen = await page.evaluate(() => {
          const el = document.activeElement!;
          const row = document.querySelector('.frame-top')!;
          // 6 px is the focus ring around the control.
          return row.contains(el) || el === document.body || el.getBoundingClientRect().top - 6 >= row.getBoundingClientRect().bottom;
        });
        expect(seen, `${step}, ${i + 1} back`).toBe(true);
      }
    }
  });

  test('the top row scrolls away where it would fill too much of the window', async ({ page }) => {
    for (const [width, height, text] of [[320, 640, ''], [360, 740, '200%'], [640, 360, '']] as const) {
      await page.setViewportSize({ width, height });
      await open(page, 'reveal');
      await page.evaluate((size) => (document.documentElement.style.fontSize = size), text);
      await page.evaluate(() => scrollTo(0, 400));
      await expect(page.locator('.frame-top'), `${width} by ${height} ${text}`).not.toBeInViewport();
      await page.goto('about:blank');
    }
  });
});

test('Tab reaches the two choices in the order they are seen', async ({ page }, info) => {
  const sizes = info.project.name === 'phone' ? [[360, 740]] : [[768, 1024], [1024, 768], [1440, 900]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width: width!, height: height! });
    for (const id of [1, 2, 3]) {
      await open(page, 'guess', id);
      await page.locator('.step-more').focus();
      const tops: number[] = [];
      for (const name of ['Check my guess', "I'm not sure, show me"]) {
        await page.keyboard.press('Tab');
        await expect(page.locator(':focus'), `lesson ${id} at ${width}`).toHaveText(name);
        tops.push((await page.locator(':focus').boundingBox())!.y);
      }
      expect(tops[1]!).toBeGreaterThan(tops[0]!);
      await page.goto('about:blank');
    }
  }
});

test('an unknown address goes home', async ({ page }) => {
  await page.goto('/#/lesson/9/guess');
  await expect(page).toHaveURL(/#\/$/);
  await expect(page).toHaveTitle('Term Sheet Translator');
});

test('every screen has its own title and the footer', async ({ page }) => {
  for (const [hash, title] of [
    ['#/', 'Term Sheet Translator'],
    ['#/sandbox', 'Sandbox | Term Sheet Translator'],
    ['#/about', 'About this page | Term Sheet Translator'],
    ['#/lesson/3/guess', 'Who gets paid first | Lesson 3 of 3 | Term Sheet Translator'],
  ]) {
    await page.goto(`/${hash}`);
    await expect(page).toHaveTitle(title!);
    await expect(page.getByRole('contentinfo')).toHaveText(
      'A teaching example with a made-up company. Not legal advice.',
    );
  }
});

test('no tick cuts through the bar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [id, value] of [
    [1, 7],
    [2, 45],
    [3, 9],
  ] as const) {
    await open(page, 'guess', id);
    await guess(page, value);
    await expect(page.locator('.tick-line')).toHaveCount(2);
    const { bar, ticks } = await page.evaluate(() => ({
      bar: document.querySelector('.payout-track')!.getBoundingClientRect().bottom,
      ticks: [...document.querySelectorAll('.tick-line')].map((el) => el.getBoundingClientRect().top),
    }));
    expect(ticks).toHaveLength(2);
    for (const top of ticks) expect(Math.abs(top - bar), `lesson ${id}`).toBeLessThanOrEqual(1);
    await page.goto('about:blank');
  }
});

test('the reveal shows the replaced phrase once, struck through', async ({ page }) => {
  for (const [id, old] of [
    [1, 'No valuation cap applies'],
    [2, 'No new option pool is created'],
    [3, 'the greater of its 1x preference or its as-converted share'],
  ] as const) {
    await open(page, 'guess', id);
    await expect(page.locator('.clause-replaced')).toHaveCount(0);
    for (const step of ['reveal', 'why']) {
      await open(page, step, id);
      await expect(page.locator('.clause-replaced')).toHaveText(`Replaced: ${old}`);
      await expect(page.locator('.clause-replaced')).toBeVisible();
      await expect(page.locator('.clause-replaced del')).toHaveCSS('text-decoration-line', 'line-through');
    }
  }
});

test('each lesson has a closed list of its words in the contract panel', async ({ page }) => {
  for (const [id, terms] of [
    [1, ['SAFE', 'Series A', 'Valuation cap', 'Post-money']],
    [2, ['Option', 'Option pool', 'Series A', 'Existing holders']],
    [3, ['Preferred stock', 'Common stock', '1x preference', 'As-converted share', 'Participating']],
  ] as const) {
    for (const step of ['guess', 'reveal', 'why']) {
      await open(page, step, id);
      const list = page.locator('.frame-paper .lesson-words');
      await expect(list.locator('dl')).toBeHidden();
      // Closed, it shares the row of the panel's title.
      const rows = await page.locator('.frame-paper').evaluate((panel) => {
        const box = (part: string) => panel.querySelector(part)!.getBoundingClientRect();
        const [title, words, next] = [box('h2'), box('.lesson-words summary'), box('.clause')];
        return { apart: Math.abs(title.top + title.height / 2 - words.top - words.height / 2), clear: next.top - words.bottom };
      });
      expect(rows.apart).toBeLessThan(2);
      expect(rows.clear).toBeGreaterThanOrEqual(0);
      await list.locator('summary').click();
      await expect(list.locator('dt')).toHaveText([...terms]);
      await expect(list.locator('dd').last()).toBeVisible();
      await page.goto('about:blank');
    }
  }
});

test('the two panels are equally tall wherever they sit side by side', async ({ page }, info) => {
  test.skip(info.project.name === 'phone');
  for (const width of [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const hash of ['#/', ...[1, 2, 3].flatMap((id) => ['guess', 'reveal', 'why'].map((step) => `#/lesson/${id}/${step}`))]) {
      await page.goto(`/${hash}`);
      await expect(page.locator('.frame-panel')).toHaveCount(2);
      const [a, b] = await page.locator('.frame-panel').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()));
      expect(a!.top, hash).toBe(b!.top);
      expect(a!.height, `${hash} at ${width}`).toBeCloseTo(b!.height, 0);
    }
  }
});

test('reading the full clause or the word list leaves the money in view, with no empty card', async ({ page }, info) => {
  test.skip(info.project.name === 'phone');
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [hash, list] of [
    ['#/', '.clause summary'],
    ['#/lesson/1/reveal', '.clause summary'],
    ['#/lesson/3/guess', '.clause summary'],
    ['#/lesson/3/reveal', '.lesson-words summary'],
  ] as const) {
    await page.goto('about:blank');
    await page.goto(`/${hash}`);
    await page.evaluate(() => document.fonts.ready);
    const height = () => page.locator('.frame-money').evaluate((el) => el.getBoundingClientRect().height);
    const before = await height();
    await page.locator(list).click();
    await expect(page.locator('details[open]')).toHaveCount(1);
    expect(await height(), hash).toBeLessThanOrEqual(before);
    // Down to the end of the contract, the amount it causes stays beside it.
    await page.locator('.frame-paper').evaluate((el) => scrollBy(0, el.getBoundingClientRect().bottom - innerHeight));
    await expect(page.locator('.payout-amount'), hash).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.payout-list'), hash).toBeInViewport({ ratio: 1 });
  }
});

test('on a phone the line about the guess is over the new amount, in the first view', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  for (const id of [1, 2, 3]) {
    await open(page, 'guess', id);
    await page.getByRole('button', { name: 'Raise the guess' }).click();
    await press(page, 'Check my guess');
    const line = page.getByText(/^Your guess was .* too (high|low)\.$/);
    await expect(line).toHaveCount(1);
    const { bottom } = await line.evaluate((el) => el.getBoundingClientRect());
    const amountTop = await page.locator('.payout-amount').evaluate((el) => el.getBoundingClientRect().top);
    expect(bottom, `lesson ${id}`).toBeLessThanOrEqual(amountTop);
    // With room for the browser's own bars, down to the bar that shows the change.
    const track = await page.locator('.payout-track').evaluate((el) => el.getBoundingClientRect().bottom);
    expect(track, `lesson ${id}`).toBeLessThanOrEqual(640);
    await page.goto('about:blank');
  }
});

test('the main button looks the same under a pointer in every step, with no underline', async ({ page }) => {
  for (const step of ['guess', 'reveal', 'why']) {
    await open(page, step);
    await page.locator('.main-button').hover();
    await expect(page.locator('.main-button')).toHaveCSS('text-decoration-line', 'none');
  }
});
