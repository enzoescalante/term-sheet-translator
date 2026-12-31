import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { checkPage, checkWords, linksToSite } from '../../scripts/check-words.ts';
import { LESSON_DEAL, type ClauseId, type DealTerms } from '../../src/deal/types.ts';
import { about, activeClause, clauses, definitions, fill, lessons, ui } from '../../src/words.ts';

const real = JSON.parse(readFileSync(new URL('../../content/words.json', import.meta.url), 'utf8'));

const VARIANTS: Record<ClauseId, string[]> = {
  safeCap: ['none', 'capped'],
  optionPool: ['none', 'existing', 'everyone'],
  preference: ['1x', '2x'],
  participation: ['no', 'yes'],
};

/** Every control setting that shows a different clause wording. */
const SHOWN: [ClauseId, string, Partial<DealTerms>, keyof DealTerms][] = [
  ['safeCap', 'none', { safeCapM: null }, 'safeCapM'],
  ['safeCap', 'capped', {}, 'safeCapM'],
  ['optionPool', 'none', { poolPct: 0 }, 'poolPct'],
  ['optionPool', 'none', { poolPct: 0, poolAbsorbedBy: 'everyone' }, 'poolAbsorbedBy'],
  ['optionPool', 'existing', {}, 'poolPct'],
  ['optionPool', 'everyone', { poolAbsorbedBy: 'everyone' }, 'poolAbsorbedBy'],
  ['preference', '1x', {}, 'preferenceMultiple'],
  ['preference', '2x', { preferenceMultiple: 2 }, 'preferenceMultiple'],
  ['participation', 'no', {}, 'participating'],
  ['participation', 'yes', { participating: true }, 'participating'],
  ['participation', 'yes', { participating: true, preferenceMultiple: 2 }, 'participating'],
];

describe('the words', () => {
  test('every clause has exactly the agreed variants', () => {
    expect(Object.fromEntries(clauses.map((c) => [c.id, Object.keys(c.variants)]))).toEqual(VARIANTS);
  });

  test('each lesson points at its clause', () => {
    expect([lessons[1].clauseId, lessons[2].clauseId, lessons[3].clauseId]).toEqual([
      'safeCap',
      'optionPool',
      'participation',
    ]);
  });

  test('the fixed interface strings are exact', () => {
    expect(ui['common.footer']).toBe('A teaching example with a made-up company. Not legal advice.');
    expect(ui['home.headline']).toBe('One phrase costs these founders {gap}.');
    expect(ui['home.start']).toBe('Start lesson 1');
    expect(ui['lesson.progress']).toBe('Lesson {n} of 3');
    expect(ui['common.skipToSandbox']).toBe('Skip to sandbox');
    expect(ui['lesson.checkGuess']).toBe('Check my guess');
    expect(ui['lesson.seeWhy']).toBe('See why');
    expect(ui['lesson.notSure']).toBe("I'm not sure, show me");
    expect(ui['lesson.result.right']).toBe('You got it');
    expect(ui['common.showFullClause']).toBe('Show the full clause');
    expect(ui['sandbox.reset']).toBe('Reset to the lesson deal');
    expect(ui['sandbox.salePriceNote']).toBe(
      'The sale price is not a contract term. The contract decides how it is split.',
    );
    expect(ui['sandbox.result.preferencesUseAll']).toBe(
      "The investors' preferences use up the whole sale price.",
    );
    expect(ui['sandbox.result.nothingToSplit']).toBe('There is nothing to split.');
    expect(ui['sandbox.result.capTooHigh']).toBe('This cap is too high to change anything here.');
  });

  test('the home line fits 62 characters', () => {
    expect(ui['home.intro']).toContain('first-time founders');
    expect(ui['home.intro']!.length).toBeLessThanOrEqual(62);
  });

  test('each lesson defines the words it leans on', () => {
    const terms = (id: 1 | 2 | 3) => lessons[id].words.map((word) => definitions[word]!.term);
    expect(terms(1)).toEqual(['SAFE', 'Series A', 'Valuation cap', 'Post-money']);
    expect(terms(2)).toEqual(['Option', 'Option pool', 'Series A', 'Existing holders']);
    expect(terms(3)).toEqual(['Preferred stock', 'Common stock', '1x preference', 'As-converted share', 'Participating']);
  });

  test('no lesson defines a word twice on its first step', () => {
    // The setup is read first, on every screen, so the contract panel does not say it again.
    const onScreen = (id: 1 | 2 | 3) => {
      const clause = clauses.find((c) => c.id === lessons[id].clauseId)!;
      return [
        lessons[id].setup,
        lessons[id].document ?? ui[`common.document.${clause.document}`],
        lessons[id].plain ?? clause.plain,
      ].join(' ');
    };
    expect(onScreen(1).match(/shares later/g)).toHaveLength(1);
    expect(onScreen(2).match(/set aside for the team/g)).toHaveLength(1);
    expect(onScreen(3).match(/paid in/g)).toHaveLength(1);
  });

  test('feedback never says the visitor was wrong', () => {
    const feedback = Object.entries(ui).filter(([key]) => key.startsWith('lesson.'));
    expect(feedback.filter(([, text]) => /wrong|incorrect/i.test(text))).toEqual([]);
  });

  test('about names everything the math leaves out', () => {
    const list = about.leftOut.join('\n').toLowerCase();
    for (const item of [
      'debt',
      'deal fees',
      'dividends',
      'escrow',
      'exercise price',
      'safe discounts',
      'a pool before the round',
      'capped participation',
      'later funding rounds',
      'options promised before the round',
      'other safes or notes',
      'a sale before the series a',
    ]) {
      expect(list).toContain(item);
    }
    expect(about.assumptions.join('\n')).toContain('treated as granted');
    expect(about.assumptions.join('\n')).toContain('usually receive nothing');
  });
});

describe('the interface words', () => {
  const src = new URL('../../src/', import.meta.url);
  const code = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => readFileSync(new URL(name, src), 'utf8'))
    .join('\n');
  // Keys written out, and keys built from a template such as `holder.${id}`, whose holes never span a dot.
  const written = new Set([...code.matchAll(/'([\w.]+)'/g)].map(([, key]) => key!));
  const built = [...code.matchAll(/ui\[`([^`]+)`\]/g)].map(
    ([, key]) => new RegExp(`^${key!.split(/\$\{[^}]*\}/).map((part) => part.replaceAll('.', '\\.')).join('[^.]+')}$`),
  );
  const isUsed = (key: string) => written.has(key) || built.some((pattern) => pattern.test(key));

  test('every one is used by a screen', () => {
    expect(Object.keys(ui).filter((key) => !isUsed(key))).toEqual([]);
  });

  test('one that no screen uses is caught', () => {
    for (const key of ['common.nobody', 'holder.short.founders.extra', 'lesson.nobody']) expect(isUsed(key), key).toBe(false);
  });
});

describe('activeClause', () => {
  test.each(SHOWN)('%s %s is filled, with its cause in the text once', (id, variantId, change, key) => {
    const shown = activeClause({ ...LESSON_DEAL, ...change }, key)!;
    expect(shown).toMatchObject({ id, variantId });
    expect(shown.text.split(shown.cause)).toHaveLength(2);
    expect(JSON.stringify([shown.termSheetLine, shown.plain, shown.text, shown.cause, shown.effect])).not.toMatch(
      /[{}]/,
    );
  });

  test('the lesson deal shows the non-participating clause', () => {
    const shown = activeClause(LESSON_DEAL, 'participating')!;
    expect(shown.variantId).toBe('no');
    expect(shown.termSheetLine).toBe('Liquidation preference: 1x non-participating');
  });

  test('the sale price has no clause', () => {
    expect(activeClause(LESSON_DEAL, 'salePriceM')).toBeNull();
  });

  test('deal terms read as money, percent, and multiples', () => {
    expect(activeClause(LESSON_DEAL, 'safeCapM')!.cause).toContain('$8M');
    expect(activeClause(LESSON_DEAL, 'poolPct')!.termSheetLine).toContain('10%');
    expect(activeClause({ ...LESSON_DEAL, safeCapM: null }, 'safeCapM')!.termSheetLine).toBe(
      'Post-money valuation cap: none',
    );
    expect(activeClause({ ...LESSON_DEAL, preferenceMultiple: 2 }, 'participating')!.text).toContain(
      '2x preference',
    );
  });
});

describe('fill', () => {
  test('puts values in, more than once if asked', () => {
    expect(fill('{gap} and {gap} of {known}', { gap: '$2M', known: '$7M' })).toBe('$2M and $2M of $7M');
  });

  test('leaves dollar patterns in values alone', () => {
    expect(fill('{gap}', { gap: '$& $1' })).toBe('$& $1');
  });

  test('throws on a token it was not given', () => {
    expect(() => fill('{gap}', { known: '4%' })).toThrow('{gap}');
    expect(() => fill('{toString}', {})).toThrow('{toString}');
  });
});

describe('check-words', () => {
  /** Problems found after one edit to a copy of the real words. */
  function problemsAfter(edit: (words: any) => void, release = false): string[] {
    const words = structuredClone(real);
    edit(words);
    return checkWords(words, { release });
  }

  test('the real words pass', () => {
    expect(checkWords(real)).toEqual([]);
  });

  test.each([
    ['an em dash', '\u2014', 'dash'],
    ['an en dash', '\u2013', 'dash'],
    ['you should', 'Maybe You  should wait.', 'you should'],
    ['good deal', 'That is a good deal.', 'good deal'],
    ['bad deal', 'That is a bad deal.', 'bad deal'],
    ['we recommend', 'We recommend it.', 'we recommend'],
    ['a minus sign', '\u2212', 'dash'],
    ['a two-em dash', '\u2e3a', 'dash'],
    ['a three-em dash', '\u2e3b', 'dash'],
    ['a small em dash', '\ufe58', 'dash'],
    ['a full-width hyphen', '\uff0d', 'dash'],
    ['a double hyphen', 'one -- two', 'double hyphen'],
    ["you'd want", "You'd want this.", "you'd want"],
    ["you'd want with a curly apostrophe", 'You\u2019d want this.', "you'd want"],
    ['you really should', 'You really should wait.', 'you really should'],
    ['should you', 'Should you wait?', 'should you'],
    ['watch out', 'Watch out here.', 'watch out'],
    ['better', 'This is better.', 'better'],
    ['fair', 'This is fair.', 'fair'],
    ['unfair', 'This is unfair.', 'unfair'],
    ['do not sign', 'Do not sign.', 'do not sign'],
    ["don't sign", "Don't sign.", "don't sign"],
    ['reject it', 'Reject it.', 'reject it'],
    ['accept it', 'Accept it.', 'accept it'],
    ['paid twice', 'They are paid twice.', 'paid twice'],
    ['a phrase over a line break', 'A good\n  deal.', 'good deal'],
    ['a phrase with a hard space', 'A good\u00a0deal.', 'good deal'],
    ['a phrase with a written hard space', 'A good&nbsp;&#160;deal.', 'good deal'],
    ['a phrase with zero-width characters', 'A go\u200bod\u2060 de\ufeffal.', 'good deal'],
  ])('rejects %s, in interface words and in clause text', (_name, text, problem) => {
    for (const found of [
      problemsAfter((w) => (w.ui['common.footer'] = text)),
      problemsAfter((w) => (w.clauses[0].variants.capped.text += ` ${text}`)),
    ]) {
      expect(found).toHaveLength(1);
      expect(found[0]).toContain(problem);
    }
  });

  test('leaves innocent words alone', () => {
    for (const text of ['The assignment is fairly short.', 'Accept items or reject items.', 'Mid-round, pre-money.']) {
      expect(problemsAfter((w) => (w.ui['common.footer'] = text))).toEqual([]);
    }
  });

  test('rejects a sentence over 20 words, except in clause text', () => {
    const twenty = `${'word '.repeat(19)}word.`;
    const long = `Fine. ${'word '.repeat(20)}word. Fine.`;
    expect(problemsAfter((w) => (w.about.howTested = twenty))).toEqual([]);
    expect(problemsAfter((w) => (w.about.howTested = long))).toEqual([expect.stringContaining('21 words')]);
    expect(problemsAfter((w) => (w.clauses[0].variants.capped.text += ` ${long}`))).toEqual([]);
  });

  test('rejects an unknown token, or one from the wrong part', () => {
    expect(problemsAfter((w) => (w.ui['common.footer'] = 'Hello {name}.'))).toEqual([
      expect.stringContaining('{name}'),
    ]);
    expect(problemsAfter((w) => (w.clauses[0].variants.capped.text += ' {gap}'))).toEqual([
      expect.stringContaining('{gap}'),
    ]);
    expect(problemsAfter((w) => (w.lessons[1].why = 'A stray { brace.'))).toHaveLength(1);
  });

  test('rejects a missing official link or source note', () => {
    expect(problemsAfter((w) => delete w.clauses[0].official.url)).toEqual([expect.stringContaining('official.url')]);
    expect(problemsAfter((w) => (w.clauses[0].official.url = 'nvca.org'))).toEqual([
      expect.stringContaining('official.url'),
    ]);
    expect(problemsAfter((w) => (w.clauses[1].sourceNote = ' '))).toEqual([expect.stringContaining('sourceNote')]);
  });

  test('rejects a missing or empty effect, plain, or official name', () => {
    const fields: [string, (w: any) => [any, string]][] = [
      ['effect', (w) => [w.clauses[0].variants.capped, 'effect']],
      ['plain', (w) => [w.clauses[2], 'plain']],
      ['official.name', (w) => [w.clauses[3].official, 'name']],
    ];
    for (const [name, find] of fields) {
      const without = (value: unknown) => (w: any) => {
        const [holder, key] = find(w);
        holder[key] = value;
      };
      expect(problemsAfter(without(undefined))).toEqual([expect.stringContaining(name)]);
      expect(problemsAfter(without(' '))).toEqual([expect.stringContaining(name)]);
    }
  });

  test('checkedOn is a real date or "unverified"', () => {
    for (const bad of ['yesterday', '12/30/2026', '2026-02-30', '', undefined]) {
      expect(problemsAfter((w) => (w.clauses[0].checkedOn = bad))).toEqual([expect.stringContaining('checkedOn')]);
    }
    expect(problemsAfter((w) => (w.clauses[0].checkedOn = 'unverified'))).toEqual([]);
  });

  test('checkedOn cannot be in the future', () => {
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    expect(problemsAfter((w) => (w.clauses[0].checkedOn = inDays(0)))).toEqual([]);
    expect(problemsAfter((w) => (w.clauses[0].checkedOn = inDays(2)))).toEqual([expect.stringContaining('future')]);
  });

  test('rejects a typed number where the math supplies it', () => {
    const places: ((w: any, text: string) => void)[] = [
      (w, text) => (w.lessons[1].why = text),
      (w, text) => (w.lessons[1].known = text),
      (w, text) => (w.lessons[2].setup = `{known} ${text}`),
      (w, text) => (w.lessons[3].question = `{answer} ${text}`),
      (w, text) => (w.clauses[0].variants.capped.effect = text),
      (w, text) => (w.ui['sandbox.result.nothingToSplit'] = text),
      (w, text) => (w.ui['home.headline'] = `{gap} ${text}`),
    ];
    for (const place of places) {
      expect(problemsAfter((w) => place(w, 'They own 10 percent.'))).toEqual([expect.stringContaining('typed number')]);
      expect(problemsAfter((w) => place(w, 'Back 1x or 2x.'))).toEqual([]);
      expect(problemsAfter((w) => place(w, 'Back 3x or 12x.'))).toHaveLength(1);
    }
  });

  test('a worked example takes its numbers from the math', () => {
    const tokens = '{cap} {companyValue} {paidIn} {perDollar} {times} {foundersBefore} {foundersNow} {newInvestors} {pool} {newInvestorsShared} {foundersShared} {first} {left} {price}';
    expect(problemsAfter((w) => (w.lessons[1].why = tokens))).toEqual([]);
    expect(problemsAfter((w) => (w.lessons[1].question = '{left} of $15M'))).toEqual([
      expect.stringContaining('typed number'),
    ]);
    expect(problemsAfter((w) => (w.lessons[1].why = 'It leaves $9M.'))).toEqual([expect.stringContaining('typed number')]);
    expect(problemsAfter((w) => (w.ui['lesson.result.cost'] = 'The phrase "{phrase}" costs {gap}.'))).toEqual([]);
  });

  test('a setup or question may state the fixed deal facts', () => {
    expect(problemsAfter((w) => (w.lessons[1].setup = 'They pay $5M.'))).toEqual([]);
    expect(problemsAfter((w) => (w.lessons[1].question = 'Now add an $8M cap.'))).toEqual([]);
  });

  test('rejects a missing part', () => {
    for (const part of ['clauses', 'lessons', 'definitions', 'ui', 'about']) {
      expect(problemsAfter((w) => delete w[part])).toContainEqual(expect.stringContaining(part));
    }
  });

  test('a lesson lists one to five words, each with a definition', () => {
    expect(problemsAfter((w) => (w.lessons[1].words = []))).toEqual([expect.stringContaining('lessons.1.words')]);
    expect(problemsAfter((w) => (w.lessons[1].words = Object.keys(w.definitions).slice(0, 6)))).toEqual([
      expect.stringContaining('lessons.1.words'),
    ]);
    expect(problemsAfter((w) => w.lessons[2].words.push('nothing'))).toEqual([expect.stringContaining('nothing')]);
    expect(problemsAfter((w) => (w.definitions.safe.meaning = ' '))).toEqual([
      expect.stringContaining('definitions.safe'),
    ]);
    expect(problemsAfter((w) => (w.definitions.safe.meaning = 'A good deal.'))).toEqual([
      expect.stringContaining('good deal'),
    ]);
  });

  test('a release also rejects unverified forms and placeholders', () => {
    const unverified = (w: any) => (w.clauses[0].checkedOn = 'unverified');
    const placeholder = (w: any) => (w.about.reportMistake = 'PLACEHOLDER');
    expect(problemsAfter(unverified, true)).toEqual([expect.stringContaining('unverified')]);
    expect(problemsAfter(placeholder)).toEqual([]);
    expect(problemsAfter(placeholder, true)).toEqual([expect.stringContaining('PLACEHOLDER')]);
  });

  test('pages are scanned for banned wording, dashes, and placeholders', () => {
    expect(checkPage('index.html', '<title>Term Sheet Translator</title>')).toEqual([]);
    expect(checkPage('index.html', '<p>You should wait &mdash; or not</p>')).toHaveLength(2);
    expect(checkPage('README.md', 'one \u2013 two')).toEqual([expect.stringContaining('README.md')]);
    expect(checkPage('README.md', 'one -- two')).toHaveLength(1);
    expect(checkPage('index.html', '<!-- a note -->')).toEqual([]);
    expect(checkPage('README.md', '| a |\n|---|\n\n---\n\nRun `x -- --y`.\n\n```\nx --y\n```\n')).toEqual([]);
    expect(checkPage('README.md', 'PLACEHOLDER')).toEqual([]);
    expect(checkPage('README.md', 'PLACEHOLDER', { release: true })).toHaveLength(1);
  });

  test('a release needs a readme that links to the live site', () => {
    const page = '<meta property="og:url" content="https://site.example/">';
    expect(linksToSite(page, '[Open the site](https://site.example)')).toBe(true);
    expect(linksToSite(page, 'No link yet.')).toBe(false);
    expect(linksToSite('', '[Open the site](https://site.example)')).toBe(false);
  });
});
