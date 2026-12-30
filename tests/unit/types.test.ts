import { expect, test } from 'vitest';
import { LESSON_DEAL } from '../../src/deal/types.ts';

test('the lesson deal holds the agreed terms', () => {
  expect(LESSON_DEAL).toEqual({
    safeCapM: 8,
    poolPct: 10,
    poolAbsorbedBy: 'existing',
    preferenceMultiple: 1,
    participating: false,
    salePriceM: 15,
  });
});
