import { formatPct } from '../deal/format.ts';
import { ownership } from '../deal/ownership.ts';
import { payout } from '../deal/payout.ts';
import { FIXED, LESSON_DEAL, type DealTerms, type HolderId } from '../deal/types.ts';
import type { LessonId } from '../route.ts';

export interface LessonDeal {
  known: DealTerms;
  changed: DealTerms;
  /** The one term that differs between `known` and `changed`. */
  changedKey: keyof DealTerms;
  /** Another version to mark on the bar at the reveal. */
  alsoShow?: DealTerms;
  asks: HolderId;
  unit: 'usd' | 'pct';
  guess: { min: number; max: number; step: number; start: number };
}

const NO_POOL: DealTerms = { ...LESSON_DEAL, poolPct: 0 };

export const lessonDeals: Record<LessonId, LessonDeal> = {
  1: {
    known: { ...NO_POOL, safeCapM: null },
    changed: NO_POOL,
    changedKey: 'safeCapM',
    asks: 'safe',
    unit: 'pct',
    guess: { min: 0, max: 20, step: 0.5, start: 4 },
  },
  2: {
    known: NO_POOL,
    changed: LESSON_DEAL,
    changedKey: 'poolPct',
    alsoShow: { ...LESSON_DEAL, poolAbsorbedBy: 'everyone' },
    asks: 'founders',
    unit: 'pct',
    guess: { min: 40, max: 80, step: 1, start: 70 },
  },
  3: {
    known: LESSON_DEAL,
    changed: { ...LESSON_DEAL, participating: true },
    changedKey: 'participating',
    asks: 'founders',
    unit: 'usd',
    guess: { min: 0, max: 15, step: 0.25, start: 7.75 },
  },
};

const million = (n: number) => `$${Number(n.toFixed(2))}M`;

/** The numbers behind each worked example, ready to print. All of them come from the math. */
export function worked({ known, changed, alsoShow }: LessonDeal): Record<string, string> {
  const before = ownership(known).pct;
  const now = ownership(changed).pct;
  // How many times as much the SAFE money buys once the cap sets its price.
  const times = now.safe / before.safe;
  const numbers: Record<string, string> = {
    companyValue: million(FIXED.preMoneyM),
    paidIn: million(FIXED.safeM),
    times: String(Number(times.toFixed(2))),
    perDollar: `$${(1 / times).toFixed(2)}`,
    foundersBefore: formatPct(before.founders),
    foundersNow: formatPct(now.founders),
    newInvestors: formatPct(now.seriesA),
    pool: formatPct(now.team),
  };
  if (changed.safeCapM !== null) numbers.cap = million(changed.safeCapM);
  if (alsoShow) {
    const shared = ownership(alsoShow).pct;
    numbers.newInvestorsShared = formatPct(shared.seriesA);
    numbers.foundersShared = formatPct(shared.founders);
  }
  if (changed.participating) {
    // The founders hold only common stock, so their money is their part of what is left.
    const left = payout(changed).usdM.founders / (now.founders / 100);
    numbers.price = million(changed.salePriceM);
    numbers.first = million(changed.salePriceM - left);
    numbers.left = million(left);
  }
  return numbers;
}
