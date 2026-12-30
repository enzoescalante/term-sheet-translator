import { describe, expect, test } from 'vitest';
import { parseRoute, toHash, type Route } from '../../src/route.ts';
import { ownership } from '../../src/deal/ownership.ts';
import { payout } from '../../src/deal/payout.ts';
import { lessonDeals } from '../../src/screens/lessonDeals.ts';

const ROUTES: Route[] = [
  { screen: 'home' },
  { screen: 'sandbox' },
  { screen: 'about' },
  ...([1, 2, 3] as const).flatMap((id) =>
    (['guess', 'reveal', 'why'] as const).map((step): Route => ({ screen: 'lesson', id, step })),
  ),
];

describe('routes', () => {
  test('every route survives a round trip', () => {
    for (const route of ROUTES) expect(parseRoute(toHash(route))).toEqual(route);
  });

  test('a lesson step has a readable address', () => {
    expect(toHash({ screen: 'lesson', id: 3, step: 'guess' })).toBe('#/lesson/3/guess');
  });

  test('an unknown or malformed address goes home', () => {
    for (const hash of [
      '',
      '#',
      '#/',
      '#/lesson',
      '#/lesson/3',
      '#/lesson/9/guess',
      '#/lesson/03/guess',
      '#/lesson/3/guess/',
      '#/lesson/3/toString',
      '#/sandbox/x',
      '#/constructor',
      'lesson/3/guess',
      '#/%E0%A4%A',
    ]) {
      expect(parseRoute(hash), hash).toEqual({ screen: 'home' });
    }
  });
});

describe('lesson deals', () => {
  test('lead to the expected numbers', () => {
    const safe = lessonDeals[1];
    expect(ownership(safe.known).pct.safe).toBeCloseTo(4, 9);
    expect(ownership(safe.changed).pct.safe).toBeCloseTo(10, 9);

    const pool = lessonDeals[2];
    expect(ownership(pool.known).pct.founders).toBeCloseTo(70, 9);
    expect(ownership(pool.changed).pct.founders).toBeCloseTo(61.25, 9);
    expect(ownership(pool.alsoShow!).pct.founders).toBeCloseTo(63, 9);

    const sale = lessonDeals[3];
    expect(payout(sale.known).usdM.founders).toBeCloseTo(7.65625, 9);
    expect(payout(sale.changed).usdM.founders).toBeCloseTo(5.5125, 9);
  });

  test('change one term at a time', () => {
    for (const { known, changed, changedKey } of Object.values(lessonDeals)) {
      expect({ ...known, [changedKey]: changed[changedKey] }).toEqual(changed);
      expect(known).not.toEqual(changed);
    }
  });
});
