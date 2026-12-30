// Fails if the built site is too slow, has an accessibility problem that
// Lighthouse can see, or ships too much JavaScript.
// Run: npm run check:speed (builds first). Set PW_CHROME to use an installed browser.
//
// serve() also lets the browser tests load the built site with the headers in netlify.toml.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const PAGES = ['#/', '#/lesson/3/guess'];
const MINIMUM = { performance: 95, accessibility: 100 };
/** All of the site's JavaScript, compressed, in bytes. */
const JAVASCRIPT_LIMIT = 60_000;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};

/** The [[headers]] blocks of netlify.toml. Reads only the plain form used there. */
function headerRules() {
  const rules = [];
  for (const line of readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8').split('\n')) {
    const path = /^\s*for = "(.+)"/.exec(line);
    const header = /^\s*([A-Za-z][A-Za-z-]+) = "(.*)"\s*$/.exec(line);
    if (path) rules.push({ path: path[1], headers: [] });
    else if (header && rules.length > 0) rules.at(-1).headers.push([header[1], header[2]]);
  }
  return rules;
}

/** Serves a built site on a free port, compressed and with Netlify's headers. */
export async function serve(dist) {
  const rules = headerRules();
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = join(dist, normalize(pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(join(dist, sep)) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    for (const { path, headers } of rules) {
      const matches = path.endsWith('*') ? pathname.startsWith(path.slice(0, -1)) : pathname === path;
      if (matches) for (const [name, value] of headers) response.setHeader(name, value);
    }
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    response.setHeader('Content-Type', type);
    let body = readFileSync(file);
    if (type.startsWith('text/') && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '')) {
      body = gzipSync(body);
      response.setHeader('Content-Encoding', 'gzip');
    }
    response.end(body);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((done) => {
      server.close(done);
      server.closeAllConnections();
    }),
  };
}

function freePort() {
  return new Promise((done) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });
}

function javascriptBytes(dist) {
  return readdirSync(dist, { recursive: true })
    .filter((name) => name.endsWith('.js'))
    .reduce((sum, name) => sum + gzipSync(readFileSync(join(dist, name))).length, 0);
}

async function main() {
  const { chromium } = await import('@playwright/test');
  const { default: lighthouse } = await import('lighthouse');
  const dist = fileURLToPath(new URL('../dist', import.meta.url));
  const problems = [];

  const bytes = javascriptBytes(dist);
  console.log(`JavaScript, compressed: ${(bytes / 1000).toFixed(1)} kB (limit ${JAVASCRIPT_LIMIT / 1000} kB)`);
  if (bytes === 0) problems.push('no JavaScript found in dist, so build first');
  if (bytes > JAVASCRIPT_LIMIT) problems.push(`JavaScript is over ${JAVASCRIPT_LIMIT / 1000} kB`);

  const site = await serve(dist);
  const port = await freePort();
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROME || undefined,
    args: [`--remote-debugging-port=${port}`],
  });
  try {
    for (const page of PAGES) {
      // Lighthouse's own default is a mid-range phone on a slow connection.
      const { lhr } = await lighthouse(`${site.url}/${page}`, {
        port,
        logLevel: 'error',
        onlyCategories: Object.keys(MINIMUM),
      });
      if (lhr.runtimeError) throw new Error(`${page}: ${lhr.runtimeError.message}`);
      if (!lhr.finalDisplayedUrl.endsWith(page)) problems.push(`${page}: Lighthouse ended on ${lhr.finalDisplayedUrl}`);
      for (const [id, minimum] of Object.entries(MINIMUM)) {
        const category = lhr.categories[id];
        const score = Math.round(category.score * 100);
        console.log(`${page} ${id}: ${score} (needs ${minimum})`);
        if (score >= minimum) continue;
        problems.push(`${page}: ${id} is ${score}, below ${minimum}`);
        for (const { id: audit, weight } of category.auditRefs) {
          const result = lhr.audits[audit];
          if (weight > 0 && result.score !== null && result.score < 1) {
            console.log(`  ${result.title}: ${result.displayValue ?? result.score}`);
          }
        }
      }
    }
  } finally {
    await browser.close();
    await site.close();
  }

  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
}

if (import.meta.main) await main();
