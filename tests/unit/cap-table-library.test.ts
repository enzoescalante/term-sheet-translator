import { CapTableRowType, fitConversion, type SAFENote } from '@1984vc/cap-table';
import { describe, expect, test } from 'vitest';
import { ownership } from '../../src/deal/ownership.ts';
import { FIXED, HOLDERS, LESSON_DEAL, type DealTerms, type PerHolder } from '../../src/deal/types.ts';

/**
 * A second opinion on who owns what, from the 1984 Ventures cap table library. It is a development
 * tool and never reaches the site. It does not model payouts, so none are compared here.
 *
 * Only pools absorbed by existing holders are compared. The library always counts the new pool
 * before it sets the Series A price, so it has no match for a pool absorbed by everyone.
 */
const DOLLARS = 1_000_000;
const FOUNDER_SHARES = 8_000_000;

/**
 * In percentage points. The library works in whole shares, rounded down, and in prices rounded up
 * to $0.00001. The lowest price in these deals is about $0.37, so rounding can move a price by up
 * to 0.003%. That moves a holding by up to about 0.0005 points, and this allows twice that. The
 * site does not round.
 */
const TOLERANCE = 0.001;

function fromLibrary(t: DealTerms): PerHolder {
  const safe: SAFENote = {
    type: CapTableRowType.Safe,
    investment: FIXED.safeM * DOLLARS,
    conversionType: 'post',
    discount: 0,
    cap: (t.safeCapM ?? 0) * DOLLARS, // The library reads 0 as "no cap".
  };
  const fit = fitConversion(
    FIXED.preMoneyM * DOLLARS,
    FOUNDER_SHARES,
    [safe],
    0, // unused options before the round
    t.poolPct / 100,
    [FIXED.seriesAM * DOLLARS],
  );
  const pct = (shares: number) => (shares / fit.totalShares) * 100;
  return {
    founders: pct(FOUNDER_SHARES),
    team: pct(fit.totalOptions),
    safe: pct(fit.convertedSafeShares),
    seriesA: pct(fit.seriesShares),
  };
}

const caps = [null, ...Array.from({ length: 17 }, (_, i) => i + 4)];
const pools = Array.from({ length: 21 }, (_, i) => i);

describe('ownership matches the 1984 cap table library', () => {
  test.each(caps)('at every pool size with a cap of %s ($M)', (safeCapM) => {
    for (const poolPct of pools) {
      const t: DealTerms = { ...LESSON_DEAL, safeCapM, poolPct, poolAbsorbedBy: 'existing' };
      const [ours, theirs] = [ownership(t).pct, fromLibrary(t)];
      for (const h of HOLDERS) {
        const gap = Math.abs(ours[h] - theirs[h]);
        expect(gap, `${h}, ${poolPct}% pool: ours ${ours[h]}, theirs ${theirs[h]}`).toBeLessThan(TOLERANCE);
      }
    }
  });
});
