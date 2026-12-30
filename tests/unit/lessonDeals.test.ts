import { describe, expect, test } from 'vitest';
import { lessonDeals, worked } from '../../src/screens/lessonDeals.ts';
import { clauses, fill, lessons } from '../../src/words.ts';

/** What the visitor reads in the last step, with the numbers in place. */
const why = (id: 1 | 2 | 3, known: string, answer: string) =>
  fill(lessons[id].why, { ...worked(lessonDeals[id]), known, answer }).split('\n');

describe('the worked examples', () => {
  // Every expected number below was worked out by hand from the deal, not copied from the app.
  test('lesson 1: $8M over $20M is $0.40 on the dollar, so $1M buys 2.5 times as much', () => {
    expect(worked(lessonDeals[1])).toMatchObject({
      cap: '$8M',
      companyValue: '$20M',
      paidIn: '$1M',
      perDollar: '$0.40',
      times: '2.5',
      foundersBefore: '76%',
      foundersNow: '70%',
    });
  });

  test('lesson 2: the new investors keep 20%, or 18% if everyone shares', () => {
    expect(worked(lessonDeals[2])).toMatchObject({
      newInvestors: '20%',
      pool: '10%',
      newInvestorsShared: '18%',
      foundersShared: '63%',
    });
  });

  test('lesson 3: $1M and $5M come back first, which leaves $9M of $15M', () => {
    expect(worked(lessonDeals[3])).toMatchObject({ first: '$6M', left: '$9M', price: '$15M', foundersNow: '61.25%' });
  });

  test('each one is two to five short sentences with every number filled in', () => {
    for (const [id, known, answer] of [
      [1, '4%', '10%'],
      [2, '70%', '61.25%'],
      [3, '$7.66M', '$5.51M'],
    ] as const) {
      const steps = why(id, known, answer);
      expect(steps.join(' ')).not.toMatch(/[{}]/);
      expect(steps.length).toBeGreaterThanOrEqual(2);
      expect(steps.join(' ').match(/[.!?](?=\s|$)/g)!.length).toBeLessThanOrEqual(5);
    }
  });
});

test('each clause is explained in at most three sentences', () => {
  for (const { id, plain } of clauses) {
    expect(plain.match(/[.!?](?=\s|$)/g)!.length, id).toBeLessThanOrEqual(3);
  }
});
