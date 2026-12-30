import { FIXED, type DealTerms, type PerHolder } from './types.ts';

/** Two conversion prices closer than this count as the same price. */
const TIE = 1e-9;

export function ownership(t: DealTerms): { pct: PerHolder; safeConvertsAt: 'cap' | 'seriesAPrice' } {
  const postMoneyM = FIXED.preMoneyM + FIXED.seriesAM;
  const seriesA = FIXED.seriesAM / postMoneyM;
  const poolShare = t.poolPct / 100;
  // A pool absorbed by existing holders sits inside the pre-money. A pool absorbed
  // by everyone is added afterwards and dilutes all four holders alike.
  const poolInside = t.poolAbsorbedBy === 'existing' ? poolShare : 0;
  const poolOutside = t.poolAbsorbedBy === 'everyone' ? poolShare : 0;
  // What founders and the SAFE split between them.
  const foundersAndSafe = 1 - seriesA - poolInside;

  // At the Series A price, each SAFE dollar buys what each Series A dollar buys.
  const atSeriesAPrice = FIXED.safeM / postMoneyM;
  // The cap price is measured without the new pool.
  const atCap = t.safeCapM === null ? 0 : (foundersAndSafe * FIXED.safeM) / t.safeCapM;
  const capWins = atCap - atSeriesAPrice > TIE;
  const safe = capWins ? atCap : atSeriesAPrice;

  const toPct = (share: number) => share * (1 - poolOutside) * 100;
  return {
    pct: {
      founders: toPct(foundersAndSafe - safe),
      team: poolOutside > 0 ? t.poolPct : toPct(poolInside),
      safe: toPct(safe),
      seriesA: toPct(seriesA),
    },
    safeConvertsAt: capWins ? 'cap' : 'seriesAPrice',
  };
}
