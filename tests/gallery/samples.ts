import type { ClauseId, HolderId, PerHolder, ShownClause } from '../../src/deal/types.ts';
import type { ClauseLabels } from '../../src/ui/ClauseCard.tsx';
import type { TermLabels } from '../../src/ui/TermControls.tsx';

export const FOOTER = 'A teaching example with a made-up company. Not legal advice.';

export const NAMES: Record<HolderId, string> = {
  founders: 'Founders',
  team: 'Team',
  safe: 'SAFE holder',
  seriesA: 'Series A',
};

export const BEFORE: PerHolder = { founders: 7.65, team: 1.25, safe: 1.1, seriesA: 5 };
export const AFTER: PerHolder = { founders: 5.51, team: 0.9, safe: 1.79, seriesA: 6.8 };

export const CLAUSE_LABELS: ClauseLabels = {
  showFull: 'Show the full clause',
  hideFull: 'Hide the full clause',
  lit: 'Highlighted phrase:',
  termSheet: 'Sample term sheet line',
  official: 'Sample official form',
  checked: 'checked',
};

export const TERM_LABELS: TermLabels = {
  less: 'Less',
  more: 'More',
  salePrice: 'Sample sale price',
  safeCap: 'Sample SAFE cap',
  noCap: 'No cap',
  pool: 'Sample new pool',
  absorbedBy: { label: 'Sample: who makes room for the pool', existing: 'Existing holders', everyone: 'Everyone' },
  preference: { label: 'Sample: paid back first', one: '1x', two: '2x' },
  participating: { label: 'Sample: shares again after that', no: 'No, one or the other', yes: 'Yes, shares again' },
};

function sample(id: ClauseId, variantId: string, text: string, cause: string): ShownClause {
  return {
    id,
    variantId,
    text,
    cause,
    document: 'Sample paper, made up for this gallery',
    termSheetLine: 'Sample line: 1x, then shares again.',
    plain: 'Sample plain words.',
    effect: 'Sample effect.',
    official: { name: 'Sample form name', url: 'https://example.com/' },
    checkedOn: 'Jan 1, 2000',
  };
}

export const CLAUSES: Record<ClauseId, ShownClause> = {
  participation: sample(
    'participation',
    'yes',
    'Sample clause. If the sample company is sold, the sample investors are paid their sample amount before anyone else. After that payment, the sample investors will also share in whatever is left, side by side with every other holder. This sentence only makes the sample longer, so that the full clause has something more to show.',
    'also share in whatever is left',
  ),
  preference: sample(
    'preference',
    'twice',
    'Sample clause. If the sample company is sold, the sample investors are paid two times their sample amount before anyone else receives a payment.',
    'two times their sample amount',
  ),
  optionPool: sample(
    'optionPool',
    'existing',
    'Sample clause. The sample price counts the new sample pool as if it already existed, so the holders before the round make room for it.',
    'as if it already existed',
  ),
  safeCap: sample(
    'safeCap',
    'cap',
    'Sample clause. The sample note turns into shares at the lower of the round price and the price set by the sample cap.',
    'the price set by the sample cap',
  ),
};
