import { HOLDERS, type HolderId, type ShownClause } from '../deal/types.ts';
import { toHash } from '../route.ts';
import type { ClauseLabels } from '../ui/ClauseCard.tsx';
import { ui } from '../words.ts';

/** The product's name at the top of every screen but Home, where it leads. */
export const NAME = { label: ui['common.siteName'], href: toHash({ screen: 'home' }) };

const byHolder = (name: (id: HolderId) => string) =>
  Object.fromEntries(HOLDERS.map((id) => [id, name(id)])) as Record<HolderId, string>;

export const HOLDER_NAMES = byHolder((id) => ui[`holder.${id}`]);
export const SHORT_HOLDER_NAMES = byHolder((id) => ui[`holder.short.${id}`]);

export const CLAUSE_LABELS: ClauseLabels = {
  showFull: ui['common.showFullClause'],
  hideFull: ui['common.hideFullClause'],
  lit: ui['common.litPhrase'],
  replaced: ui['common.replaced'],
  termSheet: ui['common.headlineTerm'],
  official: `${ui['common.sampleNote']} ${ui['common.officialForm']}`,
  checked: ui['common.checked'],
};

/** A date such as 2026-12-30, written out. */
export function writeDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
}

/** The clause with its document explained and its date written out. */
export function forCard(clause: ShownClause): ShownClause {
  return {
    ...clause,
    document: ui[`common.document.${clause.document}`],
    checkedOn: writeDate(clause.checkedOn),
  };
}

/** A change has to rest this many milliseconds before it is read aloud. */
export const REST = 500;
