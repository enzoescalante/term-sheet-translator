// On a computer every page is one steady screen. Nothing scrolls until the visitor opens a longer
// explanation, and then only that panel does.
import { expect, test, type Page } from '@playwright/test';

const PAGES = [
  '#/',
  ...[1, 2, 3].flatMap((id) => ['guess', 'reveal', 'why'].map((step) => `#/lesson/${id}/${step}`)),
  '#/sandbox',
  '#/about',
];

// The last three are what a browser's own bars leave of a small laptop's screen.
const SIZES = [[1724, 964], [1440, 900], [1280, 800], [1280, 720], [1024, 768], [1366, 650], [1280, 680], [1024, 700]] as const;

test.beforeEach(({}, info) => test.skip(info.project.name === 'phone', 'a phone scrolls'));

async function open(page: Page, hash: string, spacing = '0px') {
  await page.goto('about:blank');
  await page.goto(`/${hash}`);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: `* { letter-spacing: ${spacing} }` });
}

/** What would have to be scrolled, in pixels: the page, and each panel. */
const hiddenBelow = (page: Page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    return {
      page: Math.max(0, root.scrollHeight - innerHeight),
      sideways: Math.max(0, root.scrollWidth - innerWidth),
      panels: [...document.querySelectorAll('.frame-panel, .about-page:not([hidden])')].map((el) => Math.max(0, el.scrollHeight - el.clientHeight)),
    };
  });

/** Where everything outside the contract panel is, so that a jump shows. */
const places = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.frame-top, h1, .frame-panel, .payout-amount, .frame-lower, .frame-lower :is(button, input, a), .frame-footer')]
      // What is inside the chosen part of About is new each time.
      .filter((el) => !el.closest('.about-page'))
      .map((el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return `${el.className || el.tagName} ${[left, top, width, height].map(Math.round).join(' ')}`;
      }),
  );

for (const [width, height] of SIZES) {
  // Browsers draw the same letters at slightly different widths, so one more line may wrap.
  for (const spacing of ['0px', '0.2px']) {
    test(`every page fits ${width} by ${height} with letters ${spacing} wider`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const hash of PAGES) {
        await open(page, hash, spacing);
        const { page: down, sideways, panels } = await hiddenBelow(page);
        expect({ hash, down, sideways, panels: panels.map((n) => (n > 1 ? n : 0)) }).toEqual({
          hash, down: 0, sideways: 0, panels: panels.map(() => 0),
        });
        // Every control and the line at the foot are really there, not only close to it.
        for (const control of await page.locator('#app :is(a, button, summary, input):visible').all()) {
          await expect(control, `${hash} ${await control.evaluate((el) => el.outerHTML.slice(0, 80))}`).toBeInViewport({ ratio: 0.95 });
        }
        await expect(page.getByRole('contentinfo')).toBeInViewport({ ratio: 0.95 });
      }
    });
  }
}

test('opening a longer explanation scrolls inside its panel, and nothing else moves', async ({ page }) => {
  test.slow();
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const [hash, opener] of [
      ['#/', '.clause summary'],
      ['#/lesson/1/guess', '.clause summary'],
      ['#/lesson/2/reveal', '.clause summary'],
      ['#/lesson/3/why', '.clause summary'],
      ['#/lesson/3/guess', '.lesson-words summary'],
      ['#/sandbox', '.clause summary'],
    ] as const) {
      const at = `${hash} at ${width} by ${height}`;
      await open(page, hash);
      const before = await places(page);
      await page.locator(opener).click();
      await expect(page.locator('details[open]')).toHaveCount(1);
      expect(await places(page), at).toEqual(before);
      expect((await hiddenBelow(page)).page, at).toBe(0);

      const paper = page.locator('.frame-paper');
      // A wheel over the panel moves its words, down to the last one, and leaves the page where it is.
      await paper.hover();
      await page.mouse.wheel(0, 4000);
      await expect.poll(() => paper.evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop)), at).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => scrollY), at).toBe(0);
      expect(await places(page), at).toEqual(before);
    }
  }
});

test('the official form in an open clause is reached with the Tab key, inside its panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, '#/lesson/2/reveal');
  await page.locator('.clause summary').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  const link = page.locator('.clause-source a');
  await expect(link).toBeFocused();
  const [inner, outer] = await Promise.all(['.clause-source a', '.frame-paper'].map((part) => page.locator(part).evaluate((el) => el.getBoundingClientRect())));
  expect(inner!.top).toBeGreaterThanOrEqual(outer!.top);
  expect(inner!.bottom).toBeLessThanOrEqual(outer!.bottom);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('a lesson keeps its panels, their titles and its main button in one place from step to step', async ({ page }) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const id of [1, 2, 3]) {
      const seen = new Set<string>();
      for (const step of ['guess', 'reveal', 'why']) {
        await open(page, `#/lesson/${id}/${step}`);
        seen.add(
          await page.evaluate(() =>
            ['.frame-paper', '.frame-money', '.frame-paper > h2', '.frame-money > h2', '.lesson-words summary', '.main-button']
              .map((part) => document.querySelector(part)!.getBoundingClientRect())
              .map(({ top, height: tall }, i) => (i < 2 ? `${Math.round(top)} ${Math.round(tall)}` : Math.round(top)))
              .join(', '),
          ),
        );
      }
      expect([...seen], `lesson ${id} at ${width} by ${height}`).toHaveLength(1);
    }
  }
});

/** Pairs of words, boxes or amounts that lie over each other, among everything with text of its own. */
const overlaps = (page: Page) =>
  page.evaluate(() => {
    const parts = [...document.querySelectorAll('#app *')]
      .filter((el) => el.matches('input[type="checkbox"], input[type="radio"]') || [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()))
      .filter((el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest('.sr-only, [aria-hidden="true"]') && el.getBoundingClientRect().width > 1)
      .map((el) => {
        if (el.matches('input')) return { el, boxes: [el.getBoundingClientRect()] };
        const own = [...el.childNodes].filter((node) => node.nodeType === 3 && node.textContent!.trim());
        const boxes = own.flatMap((node) => {
          const range = document.createRange();
          range.selectNode(node);
          return [...range.getClientRects()];
        });
        return { el, boxes };
      });
    const found: string[] = [];
    parts.forEach((a, i) => {
      for (const b of parts.slice(i + 1)) {
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        // The letters are a little smaller than their line.
        const hit = a.boxes.some((p) => b.boxes.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 6));
        if (hit) found.push(`${a.el.textContent || a.el.outerHTML} / ${b.el.textContent || b.el.outerHTML}`);
      }
    });
    return found;
  });

for (const spacing of ['0px', '0.2px']) {
  test(`no words lie over each other, and no link on Home takes two lines, with letters ${spacing} wider`, async ({ page }) => {
    test.slow();
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      for (const hash of PAGES) {
        await open(page, hash, spacing);
        expect(await overlaps(page), `${hash} at ${width} by ${height}`).toEqual([]);
        if (hash !== '#/') continue;
        for (const link of await page.locator('.frame-body a').all()) {
          const lines = await link.evaluate((el) => {
            const words = document.createRange();
            words.selectNodeContents(el);
            return new Set([...words.getClientRects()].map((r) => Math.round(r.top))).size;
          });
          expect(lines, `${await link.textContent()} at ${width} by ${height}`).toBe(1);
        }
      }
    }
  });
}

test('no words in the sandbox lie over each other, whatever is changed', async ({ page }) => {
  test.slow();
  for (const [width, height] of [...SIZES, [1200, 720], [1199, 720]] as const) {
    await page.setViewportSize({ width, height });
    for (const spacing of ['0px', '0.2px']) {
      await open(page, '#/sandbox', spacing);
      const slider = (name: string) => page.getByRole('slider', { name, exact: true });
      const at = `${width} by ${height} with ${spacing}`;
      // The widest amounts and the longest notes.
      await slider('Sale price').fill('100');
      expect(await overlaps(page), `top price at ${at}`).toEqual([]);
      await slider('SAFE valuation cap').fill('20');
      expect(await overlaps(page), `top cap at ${at}`).toEqual([]);
      await page.getByRole('radio', { name: 'Everyone' }).check();
      expect(await overlaps(page), `everyone at ${at}`).toEqual([]);
      await slider('New option pool').fill('0');
      expect(await overlaps(page), `no pool at ${at}`).toEqual([]);
      // The reason is on the line of its question.
      const middles = await page.getByRole('group', { name: 'Who makes room for the pool' }).locator('legend, .field-note').evaluateAll((all) =>
        all.map((el) => el.getBoundingClientRect()).map(({ top, bottom }) => (top + bottom) / 2),
      );
      expect(Math.abs(middles[0]! - middles[1]!), `reason at ${at}`).toBeLessThanOrEqual(2);
      await page.getByRole('checkbox', { name: 'No cap' }).check();
      expect(await overlaps(page), `no cap at ${at}`).toEqual([]);
      await page.getByRole('radio', { name: '2x, double' }).check();
      await page.getByRole('radio', { name: 'Participating', exact: true }).check();
      expect(await overlaps(page), `rights at ${at}`).toEqual([]);
      const { page: down, panels } = await hiddenBelow(page);
      expect(Math.max(down, ...panels), at).toBeLessThanOrEqual(1);
    }
  }
});

test('a panel that scrolls can be scrolled with the keys, and one that does not is no stop on the way', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, '#/lesson/2/reveal');
  const cash = page.locator('.frame-money');
  await expect(cash).not.toHaveAttribute('tabindex');
  // Some visitors set wider lines for all pages, and then even the money needs more room than it has.
  await page.addStyleTag({ content: '.frame-money * { line-height: 2.4 !important }' });
  await expect(cash).toHaveAttribute('tabindex', '0');
  await expect(page.getByRole('region', { name: 'The money' })).toHaveCount(1);
  await cash.focus();
  await page.keyboard.press('End');
  await expect.poll(() => cash.evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop))).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('About shows one part at a time, chosen from a list that stays put', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, '#/about');
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(6);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  const before = await places(page);
  for (const tab of await tabs.all()) {
    await tab.click();
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    await expect(page.getByRole('tabpanel', { name: (await tab.textContent())! })).toBeVisible();
    expect(await places(page)).toEqual(before);
    const { page: down, panels } = await hiddenBelow(page);
    expect([down, ...panels]).toEqual([0, 0]);
  }
  // The arrow keys move along the list, and around its ends.
  await tabs.last().press('ArrowDown');
  await expect(tabs.first()).toBeFocused();
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await tabs.first().press('ArrowUp');
  await expect(tabs.last()).toBeFocused();
  await tabs.last().press('Home');
  await expect(tabs.first()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(tabs.nth(1)).not.toBeFocused();
});

test('a window too low for a steady screen scrolls as a page, so nothing is lost', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  for (const hash of PAGES) {
    await open(page, hash);
    const { panels } = await hiddenBelow(page);
    expect(panels.every((n) => n <= 1), hash).toBe(true);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.getByRole('contentinfo'), hash).toBeInViewport({ ratio: 0.95 });
  }
});
