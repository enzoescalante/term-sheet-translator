import { describe, expect, test } from 'vitest';
import * as fc from 'fast-check';
import { formatGap, formatPct, formatShares, formatSplit } from '../../src/deal/format.ts';
import { ownership } from '../../src/deal/ownership.ts';
import { payout } from '../../src/deal/payout.ts';
import { FIXED, HOLDERS, LESSON_DEAL, type DealTerms, type PerHolder } from '../../src/deal/types.ts';

const deal = (o: Partial<DealTerms> = {}): DealTerms => ({ ...LESSON_DEAL, ...o });

function near(actual: PerHolder, expected: number[]) {
  HOLDERS.forEach((h, i) => expect(actual[h], h).toBeCloseTo(expected[i]!, 9));
}

const sum = (v: PerHolder) => HOLDERS.reduce((total, h) => total + v[h], 0);

/**
 * Any number in the range. `fc.double` alone mostly picks numbers very close to zero, so half of
 * these are spread evenly, in steps of $1 (or a millionth of a percentage point).
 */
const anywhere = (min: number, max: number) =>
  fc.oneof(
    fc.integer({ min: min * 1e6, max: max * 1e6 }).map((n) => n / 1e6),
    fc.double({ min, max, noNaN: true }),
  );

/** Any deal the sandbox controls can produce. */
const sandboxDeal = (salePriceM: fc.Arbitrary<number> = anywhere(0, 100)) =>
  fc.record<DealTerms>({
    safeCapM: fc.option(anywhere(4, 20), { nil: null }),
    poolPct: anywhere(0, 20),
    poolAbsorbedBy: fc.constantFrom('existing', 'everyone'),
    preferenceMultiple: fc.constantFrom(1, 2),
    participating: fc.boolean(),
    salePriceM,
  });

test.each<[Partial<DealTerms>, number[], string]>([
  [{ safeCapM: null, poolPct: 0 }, [76, 0, 4, 20], 'seriesAPrice'],
  [{ poolPct: 0 }, [70, 0, 10, 20], 'cap'],
  [{}, [61.25, 10, 8.75, 20], 'cap'],
  [{ poolAbsorbedBy: 'everyone' }, [63, 10, 9, 18], 'cap'],
  [{ safeCapM: 20 }, [66, 10, 4, 20], 'seriesAPrice'],
  [{ safeCapM: 20, poolPct: 0 }, [76, 0, 4, 20], 'seriesAPrice'],
  [{ safeCapM: 16, poolPct: 16 }, [60, 16, 4, 20], 'seriesAPrice'],
  [{ safeCapM: 4, poolPct: 20 }, [45, 20, 15, 20], 'cap'],
])('ownership %o', (o, pct, at) => {
  near(ownership(deal(o)).pct, pct);
  expect(ownership(deal(o)).safeConvertsAt).toBe(at);
});

test.each<[Partial<DealTerms>, number[]]>([
  [{}, [7.65625, 1.25, 1.09375, 5]],
  [{ participating: true }, [5.5125, 0.9, 1.7875, 6.8]],
  [{ salePriceM: 3 }, [0, 0, 0.5, 2.5]],
  [{ salePriceM: 0 }, [0, 0, 0, 0]],
  [{ salePriceM: 25 }, [15.3125, 2.5, 2.1875, 5]],
  [{ salePriceM: 30 }, [18.375, 3, 2.625, 6]],
  [{ salePriceM: 50, preferenceMultiple: 2 }, [30.625, 5, 4.375, 10]],
  [{ salePriceM: 60, preferenceMultiple: 2, participating: true }, [29.4, 4.8, 6.2, 19.6]],
])('payout %o', (o, usd) => near(payout(deal(o)).usdM, usd));

test.each<[Partial<DealTerms>, string[]]>([
  [{}, ['safe']],
  [{ salePriceM: 3 }, []],
  [{ salePriceM: 30 }, ['safe', 'seriesA']],
  [{ salePriceM: 30, participating: true }, []],
])('converted %o', (o, who) => expect(payout(deal(o)).converted).toEqual(who));

test.each<[number, string | null]>([[0, 'noSale'], [3, 'preferencesUseItAll'], [6, 'preferencesUseItAll'], [6.5, null]])(
  'founderZeroReason at $%sM', (salePriceM, why) => expect(payout(deal({ salePriceM })).founderZeroReason).toBe(why));

test.each([25, 40, 100])('participation costs founders $3.675M at $%sM', (salePriceM) => {
  const f = (participating: boolean) => payout(deal({ salePriceM, participating })).usdM.founders;
  expect(f(false) - f(true)).toBeCloseTo(3.675, 9);
});

test('any allowed deal pays out exactly the sale price, never negative', async () => {
  await fc.assert(
    fc.property(sandboxDeal(), (t) => {
      const { usdM } = payout(t);
      for (const h of HOLDERS) {
        expect(Number.isFinite(usdM[h])).toBe(true);
        expect(usdM[h]).toBeGreaterThanOrEqual(0);
      }
      expect(sum(usdM)).toBeCloseTo(t.salePriceM, 9);
    }),
    { numRuns: 2000 },
  );
});

test('printed amounts add up to the sale price for any allowed deal', async () => {
  const wholeCents = fc.integer({ min: 0, max: 10000 }).map((c) => c / 100);
  await fc.assert(
    fc.property(sandboxDeal(wholeCents), (t) => {
      const shown = formatSplit(payout(t).usdM, t.salePriceM);
      let cents = 0;
      for (const h of HOLDERS) {
        expect(shown[h]).toMatch(/^\$\d+\.\d{2}M$/);
        cents += Math.round(Number(shown[h].slice(1, -1)) * 100);
      }
      expect(cents).toBe(Math.round(t.salePriceM * 100));
    }),
    { numRuns: 2000 },
  );
});

test('printed ownership adds up to 100% for any allowed deal', async () => {
  await fc.assert(
    fc.property(sandboxDeal(), (t) => {
      const { pct } = ownership(t);
      const shown = formatShares(pct);
      let hundredths = 0;
      for (const h of HOLDERS) {
        expect(shown[h]).toMatch(/^\d+(\.\d{1,2})?%$/);
        expect(Math.abs(parseFloat(shown[h]) - pct[h])).toBeLessThan(0.01 + 1e-9);
        hundredths += Math.round(parseFloat(shown[h]) * 100);
      }
      expect(hundredths).toBe(10_000);
    }),
    { numRuns: 2000 },
  );
});

test('participating never pays founders more than non-participating', async () => {
  await fc.assert(
    fc.property(sandboxDeal(), (t) => {
      const founders = (participating: boolean) => payout({ ...t, participating }).usdM.founders;
      expect(founders(true)).toBeLessThanOrEqual(founders(false) + 1e-9);
    }),
    { numRuns: 2000 },
  );
});

/** Room for the last digits of floating-point math, in $M or percentage points. */
const NOISE = 1e-9;

test('raising the sale price never lowers what any holder is paid', async () => {
  await fc.assert(
    fc.property(sandboxDeal(), anywhere(0, 100), (t, other) => {
      const lower = payout({ ...t, salePriceM: Math.min(t.salePriceM, other) }).usdM;
      const higher = payout({ ...t, salePriceM: Math.max(t.salePriceM, other) }).usdM;
      for (const h of HOLDERS) expect(higher[h], h).toBeGreaterThanOrEqual(lower[h] - NOISE);
    }),
    { numRuns: 2000 },
  );
});

test("lowering the SAFE cap never raises the founders' ownership or lowers the SAFE investor's", async () => {
  await fc.assert(
    fc.property(sandboxDeal(), sandboxDeal(), (t, { safeCapM: other }) => {
      // No cap at all is the highest cap there is.
      const [low, high] = [t.safeCapM, other].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
      const withLow = ownership({ ...t, safeCapM: low! }).pct;
      const withHigh = ownership({ ...t, safeCapM: high! }).pct;
      expect(withLow.founders).toBeLessThanOrEqual(withHigh.founders + NOISE);
      expect(withLow.safe).toBeGreaterThanOrEqual(withHigh.safe - NOISE);
    }),
    { numRuns: 2000 },
  );
});

test('going from a 1x to a 2x preference never raises what the founders are paid', async () => {
  await fc.assert(
    fc.property(sandboxDeal(), (t) => {
      const founders = (preferenceMultiple: 1 | 2) => payout({ ...t, preferenceMultiple }).usdM.founders;
      expect(founders(2)).toBeLessThanOrEqual(founders(1) + NOISE);
    }),
    { numRuns: 2000 },
  );
});

test('when non-participating, neither investor gains by switching its own choice', async () => {
  const INVESTORS = ['safe', 'seriesA'] as const;
  type Investor = (typeof INVESTORS)[number];

  /** Worked out here from the rules, so that the test does not lean on the code it checks. */
  function paidWhen(t: DealTerms, converts: Record<Investor, boolean>): PerHolder {
    const { pct } = ownership(t);
    const owed = {
      safe: converts.safe ? 0 : FIXED.safeM * t.preferenceMultiple,
      seriesA: converts.seriesA ? 0 : FIXED.seriesAM * t.preferenceMultiple,
    };
    const owedM = owed.safe + owed.seriesA;
    // If the money runs short, each preference is paid in the same proportion.
    const part = owedM > t.salePriceM ? t.salePriceM / owedM : 1;
    const leftM = Math.max(0, t.salePriceM - owedM);
    const sharing = pct.founders + pct.team + (converts.safe ? pct.safe : 0) + (converts.seriesA ? pct.seriesA : 0);
    const share = (h: keyof PerHolder) => (leftM * pct[h]) / sharing;
    return {
      founders: share('founders'),
      team: share('team'),
      safe: converts.safe ? share('safe') : owed.safe * part,
      seriesA: converts.seriesA ? share('seriesA') : owed.seriesA * part,
    };
  }

  await fc.assert(
    fc.property(sandboxDeal(), (deal) => {
      const t = { ...deal, participating: false };
      const { usdM, converted } = payout(t);
      const chosen = { safe: converted.includes('safe'), seriesA: converted.includes('seriesA') };
      near(usdM, HOLDERS.map((h) => paidWhen(t, chosen)[h]));
      for (const i of INVESTORS) {
        const switched = paidWhen(t, { ...chosen, [i]: !chosen[i] });
        expect(switched[i], i).toBeLessThanOrEqual(usdM[i] + 2 * NOISE);
      }
    }),
    { numRuns: 2000 },
  );
});

test('participation does not always pay an investor more', () => {
  // The Series A investor stops converting and takes its money back first, so less is left to share.
  const t = deal({ safeCapM: 4, poolPct: 0, salePriceM: 40 });
  near(payout(t).usdM, [24, 0, 8, 8]);
  near(payout({ ...t, participating: true }).usdM, [20.4, 0, 7.8, 11.8]);
});

describe('formatting', () => {
  test('formatSplit gives leftover cents to the largest remainders', () => {
    // 7.65625 + 1.25 + 1.09375 + 5 = 15. Rounding each alone would print 15.00 only by luck.
    expect(formatSplit(payout(deal()).usdM, 15)).toEqual({
      founders: '$7.66M', team: '$1.25M', safe: '$1.09M', seriesA: '$5.00M',
    });
    expect(formatSplit({ founders: 0.334, team: 0.333, safe: 0.333, seriesA: 0 }, 1)).toEqual({
      founders: '$0.34M', team: '$0.33M', safe: '$0.33M', seriesA: '$0.00M',
    });
  });

  test('formatShares gives the leftover to the largest remainders and drops empty decimals', () => {
    expect(formatShares({ founders: 100 / 3, team: 100 / 3, safe: 100 / 3, seriesA: 0 })).toEqual({
      founders: '33.34%', team: '33.33%', safe: '33.33%', seriesA: '0%',
    });
    expect(formatShares(ownership(deal()).pct)).toEqual({
      founders: '61.25%', team: '10%', safe: '8.75%', seriesA: '20%',
    });
  });

  test.each([[61.25, '61.25%'], [9, '9%'], [8.75, '8.75%'], [70, '70%'], [61.249999999999, '61.25%']])(
    'formatPct %s', (n, shown) => expect(formatPct(n)).toBe(shown));

  test.each<[number, number, 'usd' | 'pct', string]>([
    [7.6, 5.5, 'usd', '$2.1M'],
    [5.5, 7.6, 'usd', '$2.1M'],
    [70, 61.2, 'pct', '8.8 points'],
    [61.2, 70, 'pct', '8.8 points'],
    [10, 9, 'pct', '1 point'],
    [10, 4, 'pct', '6 points'],
    [70, 61.25, 'pct', '8.75 points'],
  ])('formatGap %s %s %s', (a, b, unit, shown) => expect(formatGap(a, b, unit)).toBe(shown));

  test('formatGap keeps the digits that the two printed percentages have', () => {
    const { founders } = ownership(deal()).pct;
    expect(founders).toBeCloseTo(61.25, 9);
    expect(formatGap(65, founders, 'pct')).toBe('3.75 points');
    expect(formatGap(70, founders, 'pct')).toBe('8.75 points');
  });
});
