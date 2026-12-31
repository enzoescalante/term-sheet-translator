import type { ShownClause } from '../deal/types.ts';

export interface ClauseLabels {
  /** Opens the full clause, such as "Show the full clause". */
  showFull: string;
  /** Closes it again, such as "Hide the full clause". Without it, `showFull` stays. */
  hideFull?: string;
  /** Read aloud just before the lit phrase, such as "Highlighted phrase:". Never shown. */
  lit?: string;
  /** Before the phrase that `replaced` names, such as "Replaced:". */
  replaced?: string;
  /** Before the short line a term sheet would use, such as "On the term sheet". */
  termSheet: string;
  /** Before the link to the official form, such as "Compare the official form". */
  official: string;
  /** Before the date, such as "Checked". */
  checked: string;
}

export interface ClauseCardProps {
  clause: ShownClause;
  lit: boolean;
  labels: ClauseLabels;
  /** The phrase this one took the place of. Shown once, struck through. */
  replaced?: string;
  /** The longest excerpt this place will hold, so that it can keep the room for it. */
  room?: string;
}

/** Most characters kept on each side of the causing phrase. */
const KEEP_BEFORE = 90;
const KEEP_AFTER = 70;

/** The words around the phrase, from the same sentence, cut between words. */
function around(text: string, cause: string): { before: string; after: string } {
  const at = text.indexOf(cause);
  // The word check catches a missing phrase before release. Show the phrase alone if one slips by.
  if (at < 0) return { before: '', after: '' };

  let before = text.slice(0, at).split(/(?<=[.!?])\s+|\n+/).at(-1)!;
  if (before.length > KEEP_BEFORE) {
    before = `… ${before.slice(before.indexOf(' ', before.length - KEEP_BEFORE) + 1)}`;
  }

  let after = text.slice(at + cause.length).split(/(?<=[.!?])\s+|\n+/)[0]!;
  if (after.length > KEEP_AFTER) {
    after = `${after.slice(0, after.lastIndexOf(' ', KEEP_AFTER)).replace(/[,;:]$/, '')} …`;
  }
  return { before, after };
}

/** The words the card shows while its full clause is closed. */
export function excerpt({ text, cause }: { text: string; cause: string }): string {
  const { before, after } = around(text, cause);
  return before + cause + after;
}

export function ClauseCard({ clause, lit, labels, replaced, room }: ClauseCardProps) {
  const { before, after } = around(clause.text, clause.cause);
  const at = clause.text.indexOf(clause.cause);
  // A new key restarts the lighting when a different clause, or version of it, comes in.
  const phrase = (
    <>
      {lit && labels.lit && <span class="sr-only">{labels.lit} </span>}
      <mark key={`${clause.id} ${clause.variantId}`} class={lit ? 'lit' : undefined}>
        {clause.cause}
      </mark>
    </>
  );
  return (
    <div class="clause">
      <p class="clause-document">{clause.document}</p>
      <p class="clause-excerpt" data-room={room}>
        <span>
          {before}
          {phrase}
          {after}
        </span>
      </p>
      {replaced && (
        <p class="clause-replaced">
          {labels.replaced} <del>{replaced}</del>
        </p>
      )}
      <details>
        <summary>
          <span class="when-closed">{labels.showFull}</span>
          <span class="when-open">{labels.hideFull ?? labels.showFull}</span>
        </summary>
        <p class="clause-text">
          {at < 0 ? (
            clause.text
          ) : (
            <>
              {clause.text.slice(0, at)}
              {phrase}
              {clause.text.slice(at + clause.cause.length)}
            </>
          )}
        </p>
        <p>
          {labels.termSheet}: <span class="clause-line">{clause.termSheetLine}</span>
        </p>
        <p class="clause-source">
          <span>{labels.official}:</span>{' '}
          <a class="link" href={clause.official.url}>
            {clause.official.name}
          </a>{' '}
          <span>
            {labels.checked} {clause.checkedOn}
          </span>
        </p>
      </details>
    </div>
  );
}
