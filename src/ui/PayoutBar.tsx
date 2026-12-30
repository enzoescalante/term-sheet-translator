import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { HOLDERS, type HolderId, type PerHolder } from '../deal/types.ts';

/** A mark measured from zero on the asked holder's own bar. */
export type Tick = { value: number; label: string };

export interface PayoutBarProps {
  values: PerHolder;
  /** Each amount, ready to print. */
  text: Record<HolderId, string>;
  names: Record<HolderId, string>;
  /** The right end of the asked holder's own bar, usually the sale price. */
  max: number;
  asks: HolderId;
  /** Says what the right end of the bar stands for, such as "of the $15M sale". */
  outOf: string;
  /** Title of the bar that splits the whole price. Not shown when compact. */
  everyone: string;
  before?: Tick;
  guess?: Tick;
  alsoShow?: Tick;
  /** Names the distance from `before`, such as "$2.14M less". The bar hatches that part and shows these words. */
  change?: string;
  compact?: boolean;
  /** Keeps the amount from being announced, for a page that announces each change itself. */
  quiet?: boolean;
  /** Compact only: the phrase behind the change, lit, on one line. */
  cause?: string;
}

function percent(value: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.max(0, (value / whole) * 100)) : 0;
}

type Kind = 'before' | 'guess' | 'also';
type Mark = Tick & { kind: Kind; at: number };
type PlacedMark = Mark & { row: number; toRight: boolean; from: number; room: number };

/**
 * Gives each label a row of its own on the roomier side of its tick, between that tick and the next.
 * An outermost tick always goes first. Its line then ends in that row, so no later label can meet it.
 */
function placeMarks(marks: Mark[]): PlacedMark[] {
  const waiting = [...marks].sort((a, b) => a.at - b.at);
  const placed: PlacedMark[] = [];
  while (waiting.length > 0) {
    const first = waiting[0]!;
    const last = waiting.at(-1)!;
    const spaces = [
      { mark: last, toRight: true, from: last.at, to: 100 },
      { mark: first, toRight: false, from: 0, to: first.at },
    ];
    if (waiting.length > 1) {
      spaces.push(
        { mark: last, toRight: false, from: waiting.at(-2)!.at, to: last.at },
        { mark: first, toRight: true, from: first.at, to: waiting[1]!.at },
      );
    }
    const best = spaces.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    waiting.splice(waiting.indexOf(best.mark), 1);
    placed.push({
      ...best.mark, row: placed.length + 2, toRight: best.toRight, from: best.from, room: best.to - best.from,
    });
  }
  // In the order given, which is the order they are read aloud.
  return marks.map((mark) => placed.find(({ kind }) => kind === mark.kind)!);
}

/** Below this share of the bar, a label beside its tick would be too narrow to read. */
const ENOUGH_ROOM = 100 / 3;

/** The latest text once it has rested, or nothing until it first changes. */
function useRested(text: string): string | null {
  const [rested, setRested] = useState<string | null>(null);
  const last = useRef(text);
  useEffect(() => {
    if (text === last.current) return;
    const timer = setTimeout(() => {
      last.current = text;
      setRested(text);
    }, 500);
    return () => clearTimeout(timer);
  }, [text]);
  return rested;
}

export function PayoutBar(props: PayoutBarProps) {
  const { values, text, names, max, asks, outOf, everyone, before, guess, alsoShow, change, compact, quiet, cause } = props;
  const id = useId();
  const total = HOLDERS.reduce((sum, holder) => sum + values[holder], 0);
  const given: [Kind, Tick | undefined][] = [['before', before], ['guess', guess], ['also', alsoShow]];
  const marks = placeMarks(
    given.flatMap(([kind, tick]) => (tick ? [{ ...tick, kind, at: percent(tick.value, max) }] : [])),
  );
  const isTight = marks.some(({ room }) => room < ENOUGH_ROOM);
  const isLoss = before !== undefined && values[asks] < before.value;
  const isGain = before !== undefined && values[asks] > before.value;
  const changed = isLoss || isGain ? change : undefined;
  const spoken = `${names[asks]} ${text[asks]} ${outOf}${changed ? `, ${changed}` : ''}`;
  const rested = useRested(spoken);
  const filled = `${percent(values[asks], max)}%`;
  const earlier = `${percent(before?.value ?? 0, max)}%`;
  const middle = before ? percent((values[asks] + before.value) / 2, max) : 0;
  const listed = compact ? HOLDERS.filter((holder) => holder !== asks) : HOLDERS;

  const split = (
    <div class={total > 0 ? 'payout-split' : 'payout-split is-empty'} aria-hidden="true">
      {HOLDERS.map((holder) => (
        <span key={holder} class="payout-part" style={{ width: `${percent(values[holder], total)}%` }}>
          <span class={`holder-${holder}`} />
        </span>
      ))}
    </div>
  );

  return (
    <div class={compact ? 'payout payout-compact' : 'payout'}>
      {compact && cause && (
        <p class="payout-cause">
          <mark key={cause} class="lit">
            {cause}
          </mark>
        </p>
      )}
      <p class="payout-asks">
        <span class="payout-name">{names[asks]}</span>{' '}
        <span class={asks === 'founders' ? 'payout-amount is-founders' : 'payout-amount'}>{text[asks]}</span>{' '}
        <span class="payout-of">{outOf}</span>
      </p>
      {!compact && (
        <>
          {!quiet && (
            <p class="sr-only" role="status">
              {rested}
            </p>
          )}
          {changed && (
            <p class={isLoss ? 'payout-change payout-loss' : 'payout-change'} style={{ '--left': `${middle}fr`, '--right': `${100 - middle}fr` }}>
              <span>
                <span class={`swatch hatch-${asks}${isGain ? ' is-gain' : ''}`} aria-hidden="true" />
                {changed}
              </span>
            </p>
          )}
          <div class={isTight ? 'payout-scale is-tight' : 'payout-scale'}>
            <div class="payout-track">
              {/* Runs from zero behind the fill, so the slide uncovers exactly the part that is lost. */}
              {changed && isLoss && <div class={`payout-gap hatch-${asks}`} style={{ width: earlier }} />}
              <div
                class={changed && isGain ? `payout-fill hatch-${asks} is-gain` : `payout-fill holder-${asks}`}
                style={{ width: filled }}
              />
              {/* A gain grows out from under the earlier amount, which stays solid. */}
              {changed && isGain && <div class={`payout-kept holder-${asks}`} style={{ width: earlier }} />}
            </div>
            {marks.map(({ kind, at, row }) => (
              <span
                key={kind}
                class={`tick-line is-${kind}`}
                style={{ '--row': row, marginLeft: `${at}%` }}
              />
            ))}
            {marks.map(({ kind, label, row, toRight, from, room }) => (
              <p
                key={kind}
                class={toRight ? 'tick-label' : 'tick-label is-left'}
                style={{ '--row': row, '--from': `${from}%`, '--room': `${room}%` }}
              >
                <span class={`tick-key is-${kind}`} aria-hidden="true" />
                <span class="tick-text">{label}</span>
              </p>
            ))}
          </div>
          <p id={id} class="payout-everyone">
            {everyone}
          </p>
        </>
      )}
      {split}
      <ul class="payout-list" aria-labelledby={compact ? undefined : id}>
        {listed.map((holder) => (
          <li key={holder}>
            <span class={`swatch holder-${holder}`} aria-hidden="true" />
            <span class="payout-who">{names[holder]}</span> <span class="payout-text">{text[holder]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
