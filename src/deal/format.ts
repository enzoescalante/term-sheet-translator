import { HOLDERS, type HolderId, type PerHolder } from './types.ts';

/**
 * Rounds each value to two decimals so that the four still add up to the total. Everyone is rounded
 * down, then the leftover hundredths go to the largest remainders. The results are in hundredths.
 */
function hundredths(values: PerHolder, total: number): { id: HolderId; count: number }[] {
  const parts = HOLDERS.map((id) => {
    // The nudge keeps an exact amount such as 0.29 from flooring to 28 hundredths.
    const exact = values[id] * 100;
    const count = Math.floor(exact + 1e-7);
    return { id, count, remainder: exact - count };
  });
  const leftover = Math.round(total * 100) - parts.reduce((sum, p) => sum + p.count, 0);
  [...parts]
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, leftover)
    .forEach((p) => p.count++);
  return parts;
}

/** Prints each amount to $0.01M. The printed amounts add up to the total. */
export function formatSplit(usdM: PerHolder, totalM: number): Record<HolderId, string> {
  const parts = hundredths(usdM, totalM).map(({ id, count }) => [id, `$${(count / 100).toFixed(2)}M`]);
  return Object.fromEntries(parts) as Record<HolderId, string>;
}

/** Prints each holder's part of the company, such as "8.75%". The printed parts add up to 100%. */
export function formatShares(pct: PerHolder): Record<HolderId, string> {
  const parts = hundredths(pct, 100).map(({ id, count }) => [id, `${count / 100}%`]);
  return Object.fromEntries(parts) as Record<HolderId, string>;
}

export function formatPct(n: number): string {
  return `${Number(n.toFixed(2))}%`;
}

/** Money goes to $0.1M. Points keep the two decimals that the percentages have, so the three add up. */
export function formatGap(a: number, b: number, unit: 'usd' | 'pct'): string {
  const gap = Math.abs(a - b);
  // The nudge rounds a half up when the math lands just below it.
  if (unit === 'usd') return `$${(gap + 1e-9).toFixed(1)}M`;
  const points = Number(gap.toFixed(2));
  return `${points} ${points === 1 ? 'point' : 'points'}`;
}
