// Writes the app's results for every grid point to checks/grid.json, for an
// independent checker. One row per deal:
// [safeCapM, poolPct, poolAbsorbedBy, preferenceMultiple, participating, salePriceM,
//  payout founders, team, safe, seriesA, owns founders, team, safe, seriesA]
import { closeSync, mkdirSync, openSync, writeSync } from 'node:fs';
import { ownership } from '../src/deal/ownership.ts';
import { payout } from '../src/deal/payout.ts';
import { HOLDERS, type DealTerms } from '../src/deal/types.ts';

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

const caps = [null, ...range(4, 20, 1)];
const pools = range(0, 20, 1);
const prices = range(0, 100, 0.5);

mkdirSync(new URL('../checks/', import.meta.url), { recursive: true });
const file = openSync(new URL('../checks/grid.json', import.meta.url), 'w');
let count = 0;
writeSync(file, '[');
for (const safeCapM of caps)
  for (const poolPct of pools)
    for (const poolAbsorbedBy of ['existing', 'everyone'] as const)
      for (const preferenceMultiple of [1, 2] as const)
        for (const participating of [false, true]) {
          const rows = prices.map((salePriceM) => {
            const t: DealTerms = {
              safeCapM, poolPct, poolAbsorbedBy, preferenceMultiple, participating, salePriceM,
            };
            const { usdM } = payout(t);
            const { pct } = ownership(t);
            return JSON.stringify([
              safeCapM, poolPct, poolAbsorbedBy, preferenceMultiple, participating, salePriceM,
              ...HOLDERS.map((h) => usdM[h]),
              ...HOLDERS.map((h) => pct[h]),
            ]);
          });
          writeSync(file, (count ? ',\n' : '\n') + rows.join(',\n'));
          count += rows.length;
        }
writeSync(file, '\n]\n');
closeSync(file);
console.log(`wrote ${count} rows to checks/grid.json`);
