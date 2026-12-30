import { ownership } from './ownership.ts';
import { FIXED, HOLDERS, type DealTerms, type PerHolder } from './types.ts';

type Investor = 'safe' | 'seriesA';

/** An investor must gain more than this to count as strictly better off. */
const GAIN = 1e-9;

export function payout(t: DealTerms): {
  usdM: PerHolder;
  converted: Investor[];
  founderZeroReason: 'noSale' | 'preferencesUseItAll' | null;
} {
  const { pct } = ownership(t);
  const preferenceM: Record<Investor, number> = {
    safe: FIXED.safeM * t.preferenceMultiple,
    seriesA: FIXED.seriesAM * t.preferenceMultiple,
  };

  // Holders in `takers` are paid their preference first. Holders in `sharers`
  // split what is left by ownership.
  function split(takers: Investor[], sharers: readonly (keyof PerHolder)[]): PerHolder {
    const usdM: PerHolder = { founders: 0, team: 0, safe: 0, seriesA: 0 };
    const owedM = takers.reduce((total, i) => total + preferenceM[i], 0);
    const paidM = Math.min(owedM, t.salePriceM);
    for (const i of takers) usdM[i] = (paidM * preferenceM[i]) / owedM;
    const leftM = t.salePriceM - paidM;
    const points = sharers.reduce((total, h) => total + pct[h], 0);
    for (const h of sharers) usdM[h] += (leftM * pct[h]) / points;
    return usdM;
  }

  const investors: Investor[] = ['safe', 'seriesA'];
  const converted: Investor[] = [];
  let usdM: PerHolder;

  if (t.participating) {
    usdM = split(investors, HOLDERS);
  } else {
    const withConverted = (who: Investor[]) =>
      split(investors.filter((i) => !who.includes(i)), ['founders', 'team', ...who]);
    usdM = withConverted(converted);
    const perPoint = (i: Investor) => preferenceM[i] / pct[i];
    for (const i of [...investors].sort((a, b) => perPoint(a) - perPoint(b))) {
      const next = withConverted([...converted, i]);
      if (next[i] > usdM[i] + GAIN) {
        converted.push(i);
        usdM = next;
      }
    }
  }

  const founderZeroReason =
    t.salePriceM === 0 ? 'noSale' : usdM.founders <= GAIN ? 'preferencesUseItAll' : null;
  return { usdM, converted, founderZeroReason };
}
