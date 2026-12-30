// Stops the build if the visitor-facing words break a rule.
// Run: node scripts/check-words.ts [--release]
import { existsSync, readFileSync } from 'node:fs';

interface Options {
  /** Also reject anything that must be settled before launch. */
  release?: boolean;
}

/** Wording that gives advice or loads the scales. A space matches any run of white space. */
const BANNED_PHRASES = [
  "you should(n't)?",
  "you'd want",
  'you really should',
  'should you',
  'good deals?',
  'bad deals?',
  'we recommend',
  'watch out',
  'better',
  'fair',
  'unfair',
  'do not sign',
  "don't sign",
  'reject it',
  'accept it',
  'paid twice',
].map((phrase): [name: string, pattern: RegExp] => [
  `"${phrase.replace(/\(.*\)\?|s\?$/, '')}"`,
  new RegExp(`\\b${phrase.replaceAll(' ', '\\s+')}\\b`, 'i'),
]);

/** En, em, and longer dashes, the minus sign, and small or full-width look-alikes. */
const DASH = /[\u2012-\u2015\u2212\u2e3a\u2e3b\ufe58\uff0d]/;

const NAMED_CHARACTERS: Record<string, string> = {
  nbsp: ' ',
  ndash: '\u2013',
  mdash: '\u2014',
  horbar: '\u2015',
  minus: '\u2212',
  apos: "'",
  rsquo: "'",
  shy: '',
  zwnj: '',
  zwj: '',
};

/** Numbers in the worked examples, from src/screens/lessonDeals.ts. */
const WORKED = [
  'cap', 'companyValue', 'paidIn', 'perDollar', 'times', 'foundersBefore', 'foundersNow',
  'newInvestors', 'pool', 'newInvestorsShared', 'foundersShared', 'first', 'left', 'price',
];

/** Tokens each part may use. src/words.ts or a screen fills them. */
const TOKENS: Record<string, string[]> = {
  clauses: ['safeCapM', 'poolPct', 'multiple', 'participation'],
  lessons: ['known', 'answer', 'gap', ...WORKED],
  definitions: [],
  ui: ['known', 'answer', 'gap', 'offBy', 'guess', 'price', 'amount', 'holder', 'phrase', 'n', 'date'],
  about: [],
};

/** Tokens that carry a number from the math. A line using one is about a result. */
const RESULT_TOKEN = new RegExp(`\\{(${['known', 'answer', 'gap', 'offBy', 'guess', 'amount', ...WORKED].join('|')})\\}`);

const MAX_WORDS = 20;
/** Most definitions in the list inside one lesson. */
const MAX_DEFINITIONS = 5;

/** Every string under a value, with its path, such as "ui.home.headline". */
function strings(value: unknown, path: string): [path: string, text: string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => strings(inner, `${path}.${key}`));
}

/** The text as a reader sees it: HTML codes decoded, invisible characters gone, plain apostrophes. */
function asSeen(text: string): string {
  return text
    .replace(/&#(?:x([0-9a-f]{1,5})|(\d{1,6}));/gi, (_, hex, dec) => String.fromCodePoint(parseInt(hex ?? dec, hex ? 16 : 10)))
    .replace(/&(\w+);/g, (code, name) => NAMED_CHARACTERS[name] ?? code)
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '')
    .replaceAll('\u2019', "'");
}

function bannedIn(where: string, text: string, release = false): string[] {
  const seen = asSeen(text);
  const problems = BANNED_PHRASES.filter(([, pattern]) => pattern.test(seen)).map(([name]) => `${where}: contains ${name}`);
  if (DASH.test(seen)) problems.push(`${where}: contains a dash`);
  if (release && seen.includes('PLACEHOLDER')) problems.push(`${where}: still says PLACEHOLDER`);
  return problems;
}

/** Page text without the places where a double hyphen is code or layout. */
function withoutMarkup(text: string): string {
  return text
    .replace(/^```[\s\S]*?^```/gm, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/<!--|-->/g, '')
    .replace(/^[\s|:-]+$/gm, '');
}

function doubleHyphen(where: string, text: string): string[] {
  return asSeen(text).includes('--') ? [`${where}: contains a double hyphen`] : [];
}

function longSentences(where: string, text: string): string[] {
  return text
    .split(/(?<=[.!?]["')]*)\s+/)
    .map((sentence) => sentence.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length)
    .filter((count) => count > MAX_WORDS)
    .map((count) => `${where}: a sentence has ${count} words, the limit is ${MAX_WORDS}`);
}

function unknownTokens(where: string, text: string, allowed: string[]): string[] {
  const rest = text.replace(/\{(\w+)\}/g, (token, name) => (allowed.includes(name) ? '' : token));
  const found = rest.match(/\{[^{}]*\}|[{}]/g) ?? [];
  return found.map((token) => `${where}: unknown token ${token}`);
}

function isResultLine(path: string, text: string): boolean {
  if (/^(lessons|ui)\./.test(path) && RESULT_TOKEN.test(text)) return true;
  return /^lessons\.\w+\.(known|why)$|^clauses\..+\.effect$|^ui\..*\.result\./.test(path);
}

function hasTypedNumber(text: string): boolean {
  return /\p{N}/u.test(text.replace(/\b[12]x\b/g, ''));
}

function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** Problems in the parsed words.json. An empty list means it passes. */
export function checkWords(words: any, { release = false }: Options = {}): string[] {
  const problems: string[] = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const [part, allowed] of Object.entries(TOKENS)) {
    const found = strings(words[part], part);
    if (found.length === 0) problems.push(`${part}: this part is missing or empty`);
    for (const [path, text] of found) {
      problems.push(...bannedIn(path, text, release), ...doubleHyphen(path, text), ...unknownTokens(path, text, allowed));
      if (!/^clauses\..+\.text$/.test(path)) problems.push(...longSentences(path, text));
      if (isResultLine(path, text) && hasTypedNumber(text)) {
        problems.push(`${path}: has a typed number, but numbers come from the math`);
      }
    }
  }

  for (const [id, { term, meaning }] of Object.entries<any>(words.definitions ?? {})) {
    if (!term?.trim() || !meaning?.trim()) problems.push(`definitions.${id}: needs a term and a meaning`);
  }
  for (const [id, lesson] of Object.entries<any>(words.lessons ?? {})) {
    const listed: string[] = lesson.words ?? [];
    if (listed.length < 1 || listed.length > MAX_DEFINITIONS) {
      problems.push(`lessons.${id}.words: needs 1 to ${MAX_DEFINITIONS} words`);
    }
    for (const word of listed) {
      if (words.definitions && !Object.hasOwn(words.definitions, word)) {
        problems.push(`lessons.${id}.words: no definition for ${word}`);
      }
    }
  }

  for (const clause of words.clauses ?? []) {
    const where = `clauses.${clause.id}`;
    const checkedOn = clause.checkedOn ?? '';
    if (!/^https:\/\/\S+$/.test(clause.official?.url ?? '')) problems.push(`${where}: official.url must be a link`);
    const required: [name: string, text: string | undefined][] = [
      ['official.name', clause.official?.name],
      ['sourceNote', clause.sourceNote],
      ['plain', clause.plain],
      ...Object.entries<any>(clause.variants ?? {}).map(([id, v]): [string, string] => [`variants.${id}.effect`, v.effect]),
    ];
    for (const [name, text] of required) if (!text?.trim()) problems.push(`${where}: ${name} is missing`);
    if (checkedOn === 'unverified') {
      if (release) problems.push(`${where}: the official form is still unverified`);
    } else if (!isRealDate(checkedOn)) {
      problems.push(`${where}: checkedOn must be YYYY-MM-DD or "unverified"`);
    } else if (checkedOn > today) {
      problems.push(`${where}: checkedOn is in the future`);
    }
  }

  return problems;
}

/** Problems in a page that is not part of words.json. */
export function checkPage(name: string, text: string, { release = false }: Options = {}): string[] {
  return [...bannedIn(name, text, release), ...doubleHyphen(name, withoutMarkup(text))];
}

/** Whether the readme links to the address that index.html gives for the live site. */
export function linksToSite(page: string, readme: string): boolean {
  const address = page.match(/property="og:url" content="([^"]+?)\/?"/)?.[1];
  return address !== undefined && readme.includes(`](${address}`);
}

function main(): void {
  const release = process.argv.includes('--release');
  const root = new URL('../', import.meta.url);
  const read = (name: string) => readFileSync(new URL(name, root), 'utf8');

  const problems = checkWords(JSON.parse(read('content/words.json')), { release });
  problems.push(...checkPage('index.html', read('index.html'), { release }));
  if (release) {
    const readme = existsSync(new URL('README.md', root)) ? read('README.md') : '';
    problems.push(...checkPage('README.md', readme, { release }));
    if (!linksToSite(read('index.html'), readme)) problems.push('README.md: needs a link to the live site');
  }

  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
  else console.log('The words pass every check.');
}

if (import.meta.main) main();
