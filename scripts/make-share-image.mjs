// Draws the two pictures of the site from the built site itself, so their words and numbers
// come from the same math as the page.
//   public/share.png            the link preview, 1200 by 630
//   .github/media/preview.png   the home screen, for the README
// Run: npm run build && node scripts/make-share-image.mjs
// Then build again, so that dist/ carries the new share.png.
// Set PW_CHROME to use an installed browser.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serve } from './lighthouse.mjs';

const path = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const { ui } = JSON.parse(readFileSync(path('content/words.json'), 'utf8'));

/** The pieces of the home screen that the link preview is composed from. */
const PIECES = {
  headline: 'h1',
  clause: '.clause-excerpt:has(mark.lit)',
  amount: '.payout-asks',
  loss: '.payout-loss',
  bar: '.payout-scale',
};

/** The pieces keep the site's own fonts and colors. This only sets their size and place. */
const SHARE_STYLE = `
  body { background: var(--page); }
  .share { display: grid; grid-template-rows: 296px 1fr; width: 1200px; height: 630px; overflow: hidden; }
  .share-top { padding: 40px 64px 0; }
  .share-name { font-size: 28px; font-weight: 600; }
  .share h1 { max-width: none; margin-top: 16px; font-size: 80px; line-height: 1.1; letter-spacing: -0.025em; }
  .share-bottom {
    display: grid; grid-template-columns: 568px 1fr; gap: 56px; align-items: start;
    padding: 48px 64px 0; background: var(--paper); border-top: 1px solid var(--edge);
  }
  .share .clause-excerpt { font-size: 31px; line-height: 1.6; }
  .share .clause-excerpt mark { white-space: nowrap; }
  .share .payout-asks { gap: 0 12px; font-size: 28px; }
  .share .payout-amount { font-size: 72px; line-height: 1.1; }
  .share .payout-loss { font-size: 28px; }
  .share .payout-loss .swatch { width: 24px; height: 24px; }
  .share .payout-track { height: 56px; }
  /* The hatching already shows the loss, and small labels are lost in a small preview. */
  .share :is(.tick-line, .tick-label) { display: none; }
`;

async function open(browser, url, options) {
  // The added styles would otherwise be refused by the site's own security policy.
  const page = await browser.newPage({ bypassCSP: true, reducedMotion: 'reduce', ...options });
  await page.goto(url);
  // The version that costs the founders, whichever one the page starts on.
  await page.getByLabel(ui['home.switch.yes'], { exact: true }).check({ force: true });
  await page.evaluate(() => {
    document.activeElement?.blur();
    return document.fonts.ready;
  });
  for (const [name, selector] of Object.entries(PIECES)) {
    const count = await page.locator(selector).count();
    if (count !== 1) throw new Error(`The home screen has ${count} matches for the ${name} (${selector}), expected 1.`);
  }
  return page;
}

async function drawShare(browser, url) {
  const page = await open(browser, url, { viewport: { width: 1200, height: 630 } });
  await page.addStyleTag({ content: SHARE_STYLE });
  await page.evaluate(
    ({ pieces, name }) => {
      const copy = (piece) => document.querySelector(pieces[piece]).cloneNode(true);
      const box = (className, ...children) => {
        const element = document.createElement('div');
        element.className = className;
        element.append(...children);
        return element;
      };
      const top = box('share-top', box('share-name', name), copy('headline'));
      const money = box('payout', copy('amount'), copy('loss'), copy('bar'));
      document.body.replaceChildren(box('share', top, box('share-bottom', copy('clause'), money)));
    },
    { pieces: PIECES, name: ui['common.siteName'] },
  );
  // Words can change length. Stop rather than save a picture with something cut off.
  const cut = await page.evaluate(() => {
    const [top, bottom] = ['.share-top', '.share-bottom'].map((name) => document.querySelector(name));
    const furthest = (box, side) => Math.max(...[...box.querySelectorAll('*')].map((e) => e.getBoundingClientRect()[side]));
    const tooTall = furthest(top, 'bottom') > bottom.getBoundingClientRect().top - 12 || furthest(bottom, 'bottom') > 630 - 24;
    const mark = bottom.querySelector('mark').getBoundingClientRect().right;
    return tooTall || furthest(top, 'right') > 1200 - 64 || mark > bottom.querySelector('.clause-excerpt').getBoundingClientRect().right;
  });
  if (cut) throw new Error('The words no longer fit the link preview. Adjust the sizes in SHARE_STYLE.');
  await page.screenshot({ path: path('public/share.png') });
}

async function drawPreview(browser, url) {
  const width = 1216;
  const page = await open(browser, url, { viewport: { width, height: 1000 }, deviceScaleFactor: 2 });
  // Down to the end of the panels, and of the main button if that comes after them.
  const end = await page.evaluate(() => {
    const bottoms = ['.frame-panels', '.frame-action']
      .map((name) => document.querySelector(name)?.getBoundingClientRect().bottom)
      .filter((bottom) => bottom !== undefined);
    return Math.max(...bottoms);
  });
  const clip = { x: 0, y: 0, width, height: Math.ceil(end + 32) };
  await page.screenshot({ path: path('.github/media/preview.png'), clip, fullPage: true });
}

if (!existsSync(path('dist/index.html'))) throw new Error('Nothing in dist/. Run npm run build first.');
mkdirSync(path('.github/media'), { recursive: true });

const site = await serve(path('dist'));
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined });
try {
  await drawShare(browser, `${site.url}/#/`);
  await drawPreview(browser, `${site.url}/#/`);
  console.log('Wrote public/share.png and .github/media/preview.png');
} finally {
  await browser.close();
  await site.close();
}
