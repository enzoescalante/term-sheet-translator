import data from '../content/words.json';
import type { ClauseId, DealTerms, ShownClause } from './deal/types.ts';

export interface Clause {
  id: ClauseId;
  document: 'SAFE' | 'Term sheet' | 'Charter';
  termSheetLine: string;
  plain: string;
  /** `cause` is an exact part of `text`, and appears in it once. */
  variants: Record<string, { text: string; cause: string; effect: string }>;
  official: { name: string; url: string };
  /** YYYY-MM-DD, or "unverified" if the form has not been opened. */
  checkedOn: string;
  /** How the wording was written. */
  sourceNote: string;
}

export interface LessonWords {
  id: 1 | 2 | 3;
  clauseId: ClauseId;
  setup: string;
  /** Where the clause comes from, in place of the usual line, if the setup has explained that document. */
  document?: string;
  /** What the clause means, in place of its own `plain`, if the setup has explained part of it. */
  plain?: string;
  known: string;
  question: string;
  why: string;
  /** Keys of `definitions`, in the order the lesson lists them. */
  words: string[];
  next: string;
}

export interface Definition {
  term: string;
  meaning: string;
}

export interface AboutWords {
  leftOut: string[];
  assumptions: string[];
  howTested: string;
  reportMistake: string;
}

export const clauses = data.clauses as unknown as Clause[];
export const lessons = data.lessons as Record<1 | 2 | 3, LessonWords>;
export const definitions: Record<string, Definition> = data.definitions;
export const about: AboutWords = data.about;
export const ui: Record<string, string> = data.ui;

/** Replaces each {token} with its value. Throws on a token without one. */
export function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{([^{}]*)\}/g, (token, name: string) => {
    if (!Object.hasOwn(values, name)) throw new Error(`No value for ${token} in "${text}"`);
    return values[name];
  });
}

/** The clause and wording behind the term that just changed, or null for the sale price. */
function activeVariant(t: DealTerms, changed: keyof DealTerms): [ClauseId, string] | null {
  switch (changed) {
    case 'safeCapM':
      return ['safeCap', t.safeCapM === null ? 'none' : 'capped'];
    case 'poolPct':
    case 'poolAbsorbedBy':
      return ['optionPool', t.poolPct === 0 ? 'none' : t.poolAbsorbedBy];
    case 'preferenceMultiple':
      return ['preference', `${t.preferenceMultiple}x`];
    case 'participating':
      return ['participation', t.participating ? 'yes' : 'no'];
    case 'salePriceM':
      return null;
  }
}

export function activeClause(t: DealTerms, changed: keyof DealTerms): ShownClause | null {
  const active = activeVariant(t, changed);
  if (!active) return null;

  const [id, variantId] = active;
  const clause = clauses.find((c) => c.id === id)!;
  const variant = clause.variants[variantId];
  const values = {
    safeCapM: t.safeCapM === null ? ui['common.capNone'] : `$${t.safeCapM}M`,
    poolPct: `${t.poolPct}%`,
    multiple: `${t.preferenceMultiple}x`,
    participation: ui[t.participating ? 'common.participating' : 'common.nonParticipating'],
  };

  return {
    id,
    variantId,
    document: clause.document,
    termSheetLine: fill(clause.termSheetLine, values),
    plain: fill(clause.plain, values),
    text: fill(variant.text, values),
    cause: fill(variant.cause, values),
    effect: fill(variant.effect, values),
    official: clause.official,
    checkedOn: clause.checkedOn,
  };
}
