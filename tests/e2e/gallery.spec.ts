import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const VIEWS = ['lesson', 'why', 'guess', 'sandbox', 'parts'] as const;

async function open(page: Page, view: (typeof VIEWS)[number]) {
  await page.goto(`/tests/gallery/?view=${view}`);
  // The dev server answers a missing page with index.html, so check that this is the gallery.
  await expect(page.locator(`#app[data-view="${view}"] h1`)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function doubleText(page: Page) {
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
}

/** Elements that stick out of the window sideways, or hold text wider than themselves. */
function cutOff(page: Page) {
  return page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    return [...document.querySelectorAll<HTMLElement>('#app *')]
      .filter((el) => el.getClientRects().length > 0 && !el.closest('.sr-only'))
      // The pinned phrase is kept to one line on purpose. The contract panel shows it whole.
      .filter((el) => !el.closest('.payout-cause'))
      .filter((el) => {
        const box = el.getBoundingClientRect();
        const clips = getComputedStyle(el).overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1;
        return box.left < -0.5 || box.right > limit + 0.5 || clips;
      })
      .map((el) => el.outerHTML.slice(0, 120));
  });
}

for (const view of VIEWS) {
  test.describe(view, () => {
    for (const text of ['normal', 'double']) {
      test(`fits a 320 px window with ${text} text`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        await open(page, view);
        if (text === 'double') await doubleText(page);
        const { scroll, client } = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        expect(scroll).toBeLessThanOrEqual(client);
        expect(await cutOff(page)).toEqual([]);
      });
    }

    test('every target is at least 44 px', async ({ page }) => {
      await open(page, view);
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '#app :is(button, a, summary, input[type="range"], label:has(input))',
          ),
        ]
          .map((el) => ({ el: el.outerHTML.slice(0, 100), box: el.getBoundingClientRect() }))
          .filter(({ box }) => box.height < 44 || box.width < 44)
          .map(({ el, box }) => `${box.width}x${box.height} ${el}`),
      );
      expect(small).toEqual([]);
    });

    test('has no axe violations', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await open(page, view);
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
    });

    test('yellow marks the causing phrase and nothing else', async ({ page }) => {
      await open(page, view);
      const yellow = await page.evaluate(() =>
        [...document.querySelectorAll('*')]
          .filter((el) => {
            const s = getComputedStyle(el);
            return [s.backgroundColor, s.backgroundImage, s.color, s.borderColor].some((v) =>
              v.includes('255, 228, 92'),
            );
          })
          .map((el) => el.tagName),
      );
      expect(yellow.every((tag) => tag === 'MARK')).toBe(true);
    });
  });
}

test('the guess changes by one step from the arrow keys and from the plus button', async ({ page }) => {
  await open(page, 'guess');
  const slider = page.getByRole('slider');
  await expect(slider).toHaveValue('7.5');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('8');
  await page.getByRole('button', { name: /^More/ }).click();
  await expect(slider).toHaveValue('8.5');
  await page.getByRole('button', { name: /^Less/ }).click();
  await page.keyboard.press('Enter');
  await expect(slider).toHaveValue('7.5');
  await expect(slider).toHaveAttribute('aria-valuetext', '$7.5M');
});

test('the plus and minus buttons stop at the ends and keep focus', async ({ page }) => {
  await open(page, 'guess');
  const slider = page.getByRole('slider');
  await slider.focus();
  await page.keyboard.press('End');
  await expect(slider).toHaveValue('15');
  const more = page.getByRole('button', { name: /^More/ });
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(slider).toHaveValue('15');
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute('aria-disabled', 'true');
});

test('the bar slides over 300 ms, or not at all with reduced motion', async ({ page }) => {
  await open(page, 'lesson');
  const bar = page.locator('.payout-fill').first();
  await expect(bar).toHaveCSS('transition-duration', '0.3s');
  await expect(page.locator('mark').first()).toHaveCSS('animation-duration', '0.3s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(bar).toHaveCSS('transition-duration', '0s');
  await expect(page.locator('.payout-part').first()).toHaveCSS('transition-duration', '0s');
  await expect(page.locator('mark').first()).toHaveCSS('animation-name', 'none');
});

test('the payout bar lists every holder with its amount', async ({ page }) => {
  await open(page, 'lesson');
  const items = page.locator('.frame-money').getByRole('list').getByRole('listitem');
  await expect(items).toHaveText([/Founders\s*\$5\.51M/, /Team\s*\$0\.90M/, /SAFE holder\s*\$1\.79M/, /Series A\s*\$6\.80M/]);
});

test('bar lengths and ticks are measured from zero', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'lesson');
  const share = await page.locator('.frame-money').evaluate((panel) => {
    const track = panel.querySelector('.payout-track')!.getBoundingClientRect();
    const fill = panel.querySelector('.payout-fill')!.getBoundingClientRect();
    const ticks = [...panel.querySelectorAll('.tick-line')].map(
      (t) => (t.getBoundingClientRect().left + t.getBoundingClientRect().width / 2 - track.left) / track.width,
    );
    return { fill: fill.width / track.width, start: fill.left - track.left, ticks: ticks.sort() };
  });
  expect(share.fill).toBeCloseTo(5.51 / 15, 1);
  expect(Math.abs(share.start)).toBeLessThanOrEqual(1);
  expect(share.ticks[0]).toBeCloseTo(7.65 / 15, 1);
  expect(share.ticks[1]).toBeCloseTo(9 / 15, 1);
});

for (const [width, text] of [[320, 'normal'], [320, 'double'], [1440, 'normal']] as const) {
  test(`ticks 0.5 apart keep readable labels at ${width} px with ${text} text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, 'parts');
    if (text === 'double') await doubleText(page);
    const groups = await page.evaluate(() =>
      [...document.querySelectorAll('.payout')].map((bar) => ({
        wide: bar.getBoundingClientRect().right,
        labels: [...bar.querySelectorAll('.tick-text')].map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const { left, right, top, bottom } = range.getBoundingClientRect();
          return { left, right, top, bottom };
        }),
      })),
    );
    expect(groups.some((g) => g.labels.length === 3)).toBe(true);
    for (const { wide, labels } of groups) {
      labels.forEach((a, i) => {
        expect(a.left).toBeGreaterThanOrEqual(0);
        expect(a.right).toBeLessThanOrEqual(wide + 0.5);
        for (const b of labels.slice(i + 1)) {
          const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
          expect(apart).toBe(true);
        }
      });
    }
  });
}

test('a $0 sale shows an empty outlined bar and never NaN', async ({ page }) => {
  await open(page, 'parts');
  const bar = page.locator('#zero .payout');
  await expect(bar).toContainText('$0');
  expect(await page.locator('#app').innerHTML()).not.toContain('NaN');
  const parts = bar.locator('.payout-part, .payout-fill');
  for (const box of await parts.all()) expect((await box.boundingBox())?.width ?? 0).toBe(0);
  for (const empty of ['.payout-track', '.payout-split']) {
    expect((await bar.locator(empty).boundingBox())!.width).toBeGreaterThan(200);
    await expect(bar.locator(empty)).not.toHaveCSS('box-shadow', 'none');
  }
});

test('the causing phrase shows before the full clause is opened, and only lights when lit', async ({ page }) => {
  await open(page, 'lesson');
  const phrase = page.locator('.clause-excerpt mark');
  await expect(phrase).toBeVisible();
  await expect(phrase).toHaveCSS('background-image', /255, 228, 92/);
  await expect(phrase).toHaveCSS('text-decoration-line', 'underline');
  const full = page.locator('.clause-text');
  await expect(full).toBeHidden();
  await page.getByText('Show the full clause').click();
  await expect(full).toBeVisible();
  await open(page, 'guess');
  await expect(phrase).toBeVisible();
  await expect(phrase).toHaveCSS('background-image', 'none');
});

test('"No cap" clears the cap, then brings the last one back', async ({ page }) => {
  await open(page, 'sandbox');
  const cap = page.getByRole('slider', { name: 'Sample SAFE cap' });
  const none = page.getByRole('checkbox', { name: 'No cap' });
  await page.getByRole('button', { name: 'More Sample SAFE cap' }).click();
  await expect(cap).toHaveValue('9');
  await none.check();
  await expect(cap).toBeDisabled();
  await expect(cap).toHaveAttribute('aria-valuetext', 'No cap');
  await none.uncheck();
  await expect(cap).toBeEnabled();
  await expect(cap).toHaveValue('9');
});

test('each term control reports the one term it changed', async ({ page }) => {
  await open(page, 'sandbox');
  const seen = page.locator('#changed');
  await page.getByRole('slider', { name: 'Sample new pool' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(seen).toHaveText('poolPct 11');
  await page.getByRole('radio', { name: 'Everyone' }).check();
  await expect(seen).toHaveText('poolAbsorbedBy everyone');
  await page.getByRole('radio', { name: '2x' }).check();
  await expect(seen).toHaveText('preferenceMultiple 2');
  await page.getByRole('radio', { name: 'Yes, shares again' }).check();
  await expect(seen).toHaveText('participating true');
  await page.getByRole('button', { name: 'Less Sample sale price' }).click();
  await expect(seen).toHaveText('salePriceM 14');
  await page.getByRole('checkbox', { name: 'No cap' }).check();
  await expect(seen).toHaveText('safeCapM null');
});

test('the compact bar stays in view on a phone while the controls are used', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, 'sandbox');
  const pinned = page.locator('.payout-compact');
  // While the big amount is on screen, a second copy would only repeat it.
  await expect(page.locator('.frame-money .payout-amount')).toBeInViewport();
  await expect(pinned).toBeHidden();
  // It arrives as soon as that amount is gone, even with part of the panel still showing.
  await page.locator('.frame-money .payout-list').evaluate((list) => list.scrollIntoView({ block: 'start' }));
  await expect(pinned).toBeVisible();
  for (const name of ['Sample new pool', 'Sample SAFE cap', 'Sample sale price']) {
    await page.getByRole('slider', { name }).focus();
    await expect(pinned).toBeVisible();
    const slider = (await page.getByRole('slider', { name }).boundingBox())!;
    const bar = (await pinned.boundingBox())!;
    expect(bar.y).toBeGreaterThanOrEqual(0);
    expect(bar.y + bar.height).toBeLessThanOrEqual(slider.y);
    expect(slider.y + slider.height).toBeLessThanOrEqual(740);
  }
});

for (const [width, height] of [[768, 1024], [1440, 900]] as const) {
  test(`the main button keeps its place from step to step at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const places = [];
    for (const view of ['guess', 'lesson', 'why'] as const) {
      await open(page, view);
      const { y, right, bottom } = await page
        .locator('.main-button')
        .evaluate((el) => el.getBoundingClientRect());
      expect(bottom).toBeLessThanOrEqual(height);
      places.push({ y: Math.round(y), right: Math.round(right) });
    }
    expect(places[1]).toEqual(places[0]);
    expect(places[2]).toEqual(places[0]);
  });
}

test('the page asks no other site for anything', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL!) && !request.url().startsWith('data:')) outside.push(request.url());
  });
  await open(page, 'lesson');
  expect(outside).toEqual([]);
});

test('keyboard focus has a ring that shows on the page and beside the blue button', async ({ page }) => {
  await open(page, 'lesson');
  for (const target of [page.locator('.frame-skip'), page.locator('.main-button')]) {
    await target.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
    await expect(target).toHaveCSS('outline-style', 'solid');
    await expect(target).toHaveCSS('outline-width', '3px');
    await expect(target).toHaveCSS('outline-color', 'rgb(20, 24, 31)');
    await expect(target).toHaveCSS('box-shadow', /rgb\(255, 255, 255\)/);
  }
});

test('the text sizes stay on the scale', async ({ page }) => {
  for (const view of VIEWS) {
    await open(page, view);
    const sizes = await page.evaluate(() => [
      ...new Set([...document.querySelectorAll('#app *')].map((el) => getComputedStyle(el).fontSize)),
    ]);
    for (const size of sizes) expect(['16px', '18px', '22px', '32px', '48px']).toContain(size);
  }
});

/** The darkest and lightest brightness (0 to 255) painted inside an element, `inset` px from its edge. */
async function brightness(page: Page, target: Locator, inset = 0) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const picture = await page.screenshot({
    clip: { x: box.x + inset, y: box.y + inset, width: box.width - 2 * inset, height: box.height - 2 * inset },
  });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
    let darkest = 255;
    let lightest = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const level = 0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!;
      darkest = Math.min(darkest, level);
      lightest = Math.max(lightest, level);
    }
    return { darkest, lightest };
  }, picture.toString('base64'));
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`forced colors in a ${colorScheme} theme keep the phrase, buttons and bar readable`, async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme, reducedMotion: 'reduce' });
    await open(page, 'lesson');
    const seen: Record<string, { darkest: number; lightest: number }> = {
      phrase: await brightness(page, page.locator('.clause-excerpt mark')),
      loss: await brightness(page, page.locator('.payout-change .swatch'), 2),
      bar: await brightness(page, page.locator('.payout-track').first(), 1),
      tick: await brightness(page, page.locator('.tick-line').first(), -3),
    };
    await expect(page.locator('.main-button')).toHaveCSS('border-top-width', '2px');
    seen.edge = await brightness(page, page.locator('.main-button'));
    await open(page, 'guess');
    seen.minus = await brightness(page, page.locator('.step-less'), 6);
    seen.plus = await brightness(page, page.locator('.step-more'), 6);
    for (const [name, { darkest, lightest }] of Object.entries(seen)) {
      expect(lightest - darkest, name).toBeGreaterThan(120);
    }
    await expect(page.locator('mark').first()).toBeVisible();
  });
}

for (const [width, height, text] of [
  [320, 640, 'normal'], [360, 740, 'normal'], [320, 480, 'normal'], [320, 640, 'double'], [360, 740, 'double'],
] as const) {
  test(`the pinned bar never hides the focused control at ${width}x${height} with ${text} text`, async ({ page }, { project }) => {
    test.skip(project.name === 'desktop', 'sets its own window size, so once is enough');
    await page.setViewportSize({ width, height });
    await open(page, 'sandbox');
    if (text === 'double') await doubleText(page);
    let shown = 0;
    const check = async () => {
      await page.waitForTimeout(60);
      const at = await page.evaluate(() => {
        const bar = document.querySelector<HTMLElement>('.frame-pinned')!;
        const visible = getComputedStyle(bar).visibility === 'visible' && bar.offsetHeight > 0;
        const { top, height } = document.activeElement!.getBoundingClientRect();
        const amount = document.querySelector('.frame-money .payout-amount')!.getBoundingClientRect();
        const inControls = !!document.activeElement!.closest('.frame-controls');
        return { bar: visible ? bar.getBoundingClientRect().bottom : 0, top, height, amount: amount.bottom, inControls };
      });
      // 6 px is the focus ring around the control.
      if (at.bar > 0) expect(at.top - 6).toBeGreaterThanOrEqual(at.bar);
      expect(at.bar).toBeLessThanOrEqual(height * 0.3);
      if (at.bar > 0) shown += 1;
      // Normal text always leaves room for the bar on a phone this tall.
      if (text === 'normal' && height >= 640 && at.inControls && at.amount < 0) expect(at.bar).toBeGreaterThan(0);
    };
    await page.locator('summary').focus();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      await check();
    }
    // Scroll down by hand, as a visitor would, so the bar has had every chance to show.
    await page.evaluate(async () => {
      for (let y = 0; y <= document.documentElement.scrollHeight; y += 100) {
        window.scrollTo(0, y);
        await new Promise((done) => requestAnimationFrame(done));
      }
    });
    await page.locator('.main-button').focus();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Shift+Tab');
      await check();
    }
    if (text === 'normal' && height >= 640) expect(shown).toBeGreaterThan(5);
  });
}

test('a run of quick changes is announced once, after it stops', async ({ page }) => {
  await open(page, 'sandbox');
  await page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    for (const region of document.querySelectorAll('[aria-live], [role="status"], output')) {
      if (region.closest('[aria-hidden="true"]')) continue;
      new MutationObserver(() => heard.push(region.textContent ?? '')).observe(region, {
        childList: true, characterData: true, subtree: true,
      });
    }
  });
  const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  await page.getByRole('slider', { name: 'Sample sale price' }).focus();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
  expect(await heard()).toEqual([]);
  await expect.poll(heard).toHaveLength(1);
  await page.waitForTimeout(700);
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(700);
  expect(await heard()).toEqual(['Founders $15.30M of the $30M sale', 'Founders $7.65M of the $15M sale']);
});

for (const view of ['lesson', 'guess', 'parts'] as const) {
  for (const [width, text] of [
    [320, 'normal'], [360, 'normal'], [768, 'normal'], [1440, 'normal'], [320, 'double'], [360, 'double'], [768, 'double'],
  ] as const) {
    test(`${view}: no label crosses a tick or leaves the bar at ${width} px with ${text} text`, async ({ page }, { project }) => {
      test.skip(project.name === 'desktop', 'sets its own window size, so once is enough');
      await page.setViewportSize({ width, height: 900 });
      await open(page, view);
      if (text === 'double') await doubleText(page);
      const problems = await page.evaluate(() => {
        const found: string[] = document.querySelector('.tick-text') ? [] : ['no tick labels at all'];
        for (const bar of document.querySelectorAll('.payout')) {
          const area = bar.getBoundingClientRect();
          const lines = [...bar.querySelectorAll('.tick-line')].map((line) => line.getBoundingClientRect());
          for (const label of bar.querySelectorAll('.tick-text, .payout-change')) {
            const range = document.createRange();
            range.selectNodeContents(label);
            const words = range.getBoundingClientRect();
            if (words.left < area.left - 0.5 || words.right > area.right + 0.5) found.push(`outside: ${label.textContent}`);
            for (const line of lines) {
              const apart =
                words.right <= line.left || words.left >= line.right || words.bottom <= line.top + 0.5 || words.top >= line.bottom - 0.5;
              if (!apart) found.push(`crossed: ${label.textContent}`);
            }
          }
        }
        return found;
      });
      expect(problems).toEqual([]);
    });
  }
}

test('the two ticks differ in more than their words', async ({ page }) => {
  await open(page, 'lesson');
  await expect(page.locator('.tick-line.is-before')).toHaveCSS('border-left-style', 'solid');
  await expect(page.locator('.tick-line.is-guess')).toHaveCSS('border-left-style', 'dashed');
});

test('a loss is hatched from the new value up to "before", and a gain from "before" up', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'lesson');
  await expect(page.locator('.payout-change')).toHaveText('$2.14M less');
  const { hatch, line, fill } = await page.locator('.frame-money').evaluate((panel) => ({
    hatch: panel.querySelector('.payout-gap')!.getBoundingClientRect().right,
    line: panel.querySelector('.tick-line.is-before')!.getBoundingClientRect().left,
    fill: panel.querySelector('.payout-fill')!.getBoundingClientRect().right,
  }));
  expect(Math.abs(hatch - line)).toBeLessThanOrEqual(2);
  expect(fill).toBeLessThan(hatch);
  await open(page, 'parts');
  await expect(page.locator('#rises .tick-line.is-before')).toBeVisible();
  await expect(page.locator('#rises .payout-gap')).toHaveCount(0);
  await expect(page.locator('#rises .payout-change')).toHaveText('$0.69M more');
  const gain = await page.locator('#rises').evaluate((part) => ({
    kept: part.querySelector('.payout-kept')!.getBoundingClientRect().right,
    line: part.querySelector('.tick-line.is-before')!.getBoundingClientRect().left,
    fill: part.querySelector('.payout-fill')!.getBoundingClientRect().right,
  }));
  expect(Math.abs(gain.kept - gain.line)).toBeLessThanOrEqual(2);
  expect(gain.fill).toBeGreaterThan(gain.kept);
});

test('a lit phrase is introduced in words, and an unlit one is not', async ({ page }) => {
  await open(page, 'lesson');
  await expect(page.locator('.clause-excerpt')).toContainText('Highlighted phrase: also share in whatever is left');
  await open(page, 'guess');
  await expect(page.locator('.clause-excerpt')).not.toContainText('Highlighted phrase');
});

test('the full-clause label says what a press will do', async ({ page }) => {
  await open(page, 'lesson');
  const summary = page.locator('summary');
  await expect(summary.getByText('Show the full clause')).toBeVisible();
  await summary.click();
  await expect(summary.getByText('Hide the full clause')).toBeVisible();
  await expect(summary.getByText('Show the full clause')).toBeHidden();
});

test('an empty note stays in the page, takes no room, and can announce', async ({ page }) => {
  await open(page, 'sandbox');
  const notes = page.locator('.field-note');
  await expect(notes).toHaveCount(6);
  for (const note of await notes.all()) {
    await expect(note).toHaveAttribute('aria-live', 'polite');
    expect(await note.evaluate((el) => getComputedStyle(el).display)).not.toBe('none');
  }
  const field = page.locator('.terms-wide .field');
  const gap = await field.evaluate(
    (el) => el.getBoundingClientRect().bottom - el.querySelector('.field-row')!.getBoundingClientRect().bottom,
  );
  expect(gap).toBeLessThanOrEqual(1);
});

test('the slider takes its own row when there is no room beside the buttons', async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 600 });
  await open(page, 'guess');
  const slider = (await page.getByRole('slider').boundingBox())!;
  const less = (await page.locator('.step-less').boundingBox())!;
  expect(slider.width).toBeGreaterThan(180);
  expect(less.y).toBeGreaterThanOrEqual(slider.y + slider.height);
});

test('the pinned bar shows the lit phrase on one line', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, 'sandbox');
  await page.getByRole('slider', { name: 'Sample new pool' }).focus();
  await page.keyboard.press('ArrowRight');
  const cause = page.locator('.frame-pinned .payout-cause');
  await expect(cause).toBeVisible();
  await expect(cause).toHaveText('as if it already existed');
  await expect(cause.locator('mark')).toHaveCSS('background-image', /255, 228, 92/);
  expect((await cause.boundingBox())!.height).toBeLessThan(40);
});

test('a quiet main button is outlined, and is as tall as the filled one', async ({ page }) => {
  await open(page, 'lesson');
  const filled = (await page.locator('.main-button').boundingBox())!;
  await open(page, 'sandbox');
  const quiet = page.locator('.main-button');
  await expect(quiet).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(quiet).toHaveCSS('border-top-color', 'rgb(20, 24, 31)');
  const box = (await quiet.boundingBox())!;
  expect(box.height).toBe(filled.height);
  expect(box.x + box.width).toBeCloseTo(filled.x + filled.width, 0);
});
