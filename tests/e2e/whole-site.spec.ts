// The built site, served with the headers in netlify.toml, as a visitor would get it.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../../scripts/lighthouse.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const FOOTER = 'A teaching example with a made-up company. Not legal advice.';
const FONTS = ['instrument-sans-latin-wght-normal', 'source-serif-4-latin-wght-normal'];
const SCREENS = [
  '#/',
  ...[1, 2, 3].flatMap((id) => ['guess', 'reveal', 'why'].map((step) => `#/lesson/${id}/${step}`)),
  '#/sandbox',
  '#/about',
];

let dist: string;
let site: Awaited<ReturnType<typeof serve>>;

test.beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), 'site-'));
  // The lock stops two builds at once. Here each test worker builds into a folder of its own.
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dist, '--emptyOutDir', '--bypass-lock'], {
    cwd: root,
    env: { ...process.env, NODE_ENV: 'production' },
    stdio: 'pipe',
  });
  site = await serve(dist);
});

test.afterAll(async () => {
  await site?.close();
  if (dist) rmSync(dist, { recursive: true, force: true });
});

/** Collects everything the walk must not produce. */
async function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(`${site.url}/`) && !url.startsWith('data:')) problems.push(`outside request: ${url}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  await page.exposeFunction('cspViolation', (what: string) => problems.push(`CSP: ${what}`));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as any).cspViolation(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return problems;
}

async function arrived(page: Page, hash: string) {
  await expect(page).toHaveURL(`${site.url}/${hash}`);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Presses Tab until the control has focus, as a visitor without a pointer would. */
async function tabTo(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  for (let presses = 0; presses < 80; presses++) {
    if (await control.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${control}`);
}

async function use(page: Page, control: Locator, key = 'Enter') {
  await tabTo(page, control);
  await page.keyboard.press(key);
}

/** The footer is there, and nothing scrolls sideways, also with every full clause open. */
async function fits(page: Page, screen: string) {
  await expect(page.getByRole('contentinfo'), screen).toHaveText(FOOTER);
  for (const [size, open] of [['', false], ['200%', false], ['200%', true], ['', true]] as const) {
    const over = await page.evaluate(
      ([size, open]) => {
        document.documentElement.style.fontSize = size;
        document.querySelectorAll('details').forEach((d) => (d.open = open));
        return document.documentElement.scrollWidth - document.documentElement.clientWidth;
      },
      [size, open] as const,
    );
    expect(over, `${screen} at ${size || '100%'}, clauses open: ${open}`).toBeLessThanOrEqual(0);
  }
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = false)));
}

test('the whole site works by keyboard at 320 px and keeps to itself', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'phone', 'the width is set here, so one project is enough');
  await page.setViewportSize({ width: 320, height: 640 });
  const problems = await watch(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const main = page.locator('.main-button');

  const response = await page.goto(`${site.url}/#/`);
  expect(response!.headers()['content-security-policy']).toContain("script-src 'self'");
  await arrived(page, '#/');
  await fits(page, '#/');
  await use(page, button('Start lesson 1'));

  for (const id of [1, 2, 3]) {
    await arrived(page, `#/lesson/${id}/guess`);
    await fits(page, `lesson ${id} guess`);
    await use(page, page.getByRole('slider'), 'ArrowRight');
    await use(page, button('Check my guess'));

    await arrived(page, `#/lesson/${id}/reveal`);
    await fits(page, `lesson ${id} reveal`);
    // The bar's width is set from a script, so this shows the policy lets the page draw.
    expect(await page.locator('.payout-fill').evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(0);
    await use(page, button('See why'));

    await arrived(page, `#/lesson/${id}/why`);
    await fits(page, `lesson ${id} why`);
    await use(page, main);
  }

  await arrived(page, '#/sandbox');
  await fits(page, '#/sandbox');
  await use(page, page.getByRole('radio', { name: 'Non-participating' }), 'ArrowRight');
  await expect(page.getByRole('radio', { name: 'Participating', exact: true })).toBeChecked();
  await fits(page, 'sandbox after a change');
  await use(page, page.getByRole('link', { name: 'Home', exact: true }));

  await arrived(page, '#/');
  await use(page, page.getByRole('link', { name: 'About this page' }));
  await arrived(page, '#/about');
  await fits(page, '#/about');

  expect(await context.cookies()).toEqual([]);
  const stored = await page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    databases: (await indexedDB.databases()).length,
    caches: (await caches.keys()).length,
    workers: (await navigator.serviceWorker.getRegistrations()).length,
  }));
  expect(stored).toEqual({ local: 0, session: 0, databases: 0, caches: 0, workers: 0 });
  expect(problems).toEqual([]);
});

test('the policy blocks an inline script, so a clean walk means something', async ({ page }) => {
  const problems = await watch(page);
  await page.goto(`${site.url}/#/`);
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.ran = true';
    document.body.append(script);
  });
  await expect.poll(() => problems.join()).toContain('CSP: script-src');
  expect(await page.evaluate(() => (window as any).ran)).toBeUndefined();
});

test('axe finds nothing on any screen or step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const hash of SCREENS) {
    await page.goto(`${site.url}/${hash}`);
    await arrived(page, hash);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`), hash).toEqual([]);
  }
});

test('ships and preloads only the two Latin fonts, and they cover every character', async ({ page }) => {
  const assets = readdirSync(join(dist, 'assets'));
  const shipped = assets.filter((name) => /\.(woff2?|ttf|otf)$/.test(name)).sort();
  expect(shipped.map((name) => name.replace(/-[\w-]{8}\.woff2$/, ''))).toEqual(FONTS);

  const requests: string[] = [];
  page.on('request', (request) => request.url().endsWith('.woff2') && requests.push(request.url()));
  await page.goto(`${site.url}/#/`);
  await arrived(page, '#/');
  const preloaded = await page
    .locator('link[rel=preload][as=font][crossorigin]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(preloaded.sort()).toEqual(shipped.map((name) => `${site.url}/assets/${name}`));
  // Each once: a preload that does not match its use would download twice.
  expect(requests.sort()).toEqual(preloaded);

  const css = readFileSync(join(dist, 'assets', assets.find((name) => name.endsWith('.css'))!), 'utf8');
  const covered = [...css.matchAll(/unicode-range:([^;}]+)/gi)].map(([, list]) =>
    list!.split(',').map((range) => {
      const [from, to] = range.trim().slice(2).split('-');
      // The build may shorten a block of 16 or 256 to one value with question marks.
      return [parseInt(from!.replaceAll('?', '0'), 16), parseInt((to ?? from!).replaceAll('?', 'F'), 16)] as const;
    }),
  );
  expect(covered).toHaveLength(FONTS.length);

  const characters = new Set<string>();
  for (const hash of SCREENS) {
    await page.goto(`${site.url}/${hash}`);
    await arrived(page, hash);
    for (const c of await page.evaluate(() => document.querySelector('#app')!.textContent!)) characters.add(c);
  }
  const words = readFileSync(join(root, 'content/words.json'), 'utf8');
  for (const c of JSON.stringify(JSON.parse(words))) characters.add(c);
  const missing = [...characters].filter((c) => {
    const code = c.codePointAt(0)!;
    return code >= 0x20 && !covered.every((ranges) => ranges.some(([from, to]) => code >= from && code <= to));
  });
  expect(missing).toEqual([]);
});

test('no page asks search engines to stay out', async ({ request }) => {
  const response = await request.get(`${site.url}/`);
  expect(response.headers()['x-robots-tag']).toBeUndefined();
  expect(await response.text()).not.toContain('noindex');
});

test('an address changed before the page starts listening still shows its screen', async ({ page }) => {
  // Changes the address right after the first paint, before anything that runs later.
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (!document.querySelector('h1')) return;
      observer.disconnect();
      location.hash = '#/sandbox';
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`${site.url}/#/about`);
  await expect(page).toHaveURL(/#\/sandbox$/);
  await expect(page.locator('h1')).toHaveText('Sandbox');
});
