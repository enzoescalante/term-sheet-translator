export type HolderId = 'founders' | 'team' | 'safe' | 'seriesA';

/** The order used for every bar and legend. */
export const HOLDERS: readonly HolderId[] = ['founders', 'team', 'safe', 'seriesA'];

export type PerHolder = Record<HolderId, number>;

/** Money fields ending in M are millions of US dollars. */
export interface DealTerms {
  safeCapM: number | null;
  poolPct: number;
  poolAbsorbedBy: 'existing' | 'everyone';
  preferenceMultiple: 1 | 2;
  participating: boolean;
  salePriceM: number;
}

export type ClauseId = 'safeCap' | 'optionPool' | 'preference' | 'participation';

/** A clause ready to show, with every token filled. */
export interface ShownClause {
  id: ClauseId;
  variantId: string;
  document: string;
  termSheetLine: string;
  plain: string;
  text: string;
  cause: string;
  effect: string;
  official: { name: string; url: string };
  checkedOn: string;
}

/** Terms of the sample deal that no control changes. */
export const FIXED = { safeM: 1, seriesAM: 5, preMoneyM: 20 } as const;

export const LESSON_DEAL: DealTerms = {
  safeCapM: 8,
  poolPct: 10,
  poolAbsorbedBy: 'existing',
  preferenceMultiple: 1,
  participating: false,
  salePriceM: 15,
};
