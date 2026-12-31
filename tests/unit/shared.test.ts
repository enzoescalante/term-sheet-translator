import { describe, expect, test } from 'vitest';
import { moneyGap } from '../../src/screens/shared.ts';

describe('moneyGap', () => {
  test('says "about" where a digit was dropped, because the printed amounts can differ by a little more', () => {
    expect(moneyGap(7.65625, 5.5125)).toBe('about $2.1M');
    expect(moneyGap(5.5125, 7.65625)).toBe('about $2.1M');
  });

  test('says an exact gap plainly', () => {
    expect(moneyGap(7.6, 5.5)).toBe('$2.1M');
    expect(moneyGap(3, 1)).toBe('$2.0M');
  });
});
