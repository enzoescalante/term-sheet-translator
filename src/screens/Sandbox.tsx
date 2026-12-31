import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { formatGap, formatPct, formatShares, formatSplit } from '../deal/format.ts';
import { ownership } from '../deal/ownership.ts';
import { payout } from '../deal/payout.ts';
import { HOLDERS, LESSON_DEAL, type DealTerms } from '../deal/types.ts';
import { toHash } from '../route.ts';
import { ClauseCard } from '../ui/ClauseCard.tsx';
import { Frame } from '../ui/Frame.tsx';
import { PayoutBar } from '../ui/PayoutBar.tsx';
import { TermControls, type TermLabels } from '../ui/TermControls.tsx';
import { useSmallLaptop, useStacked, useWide } from '../ui/useStacked.ts';
import { activeClause, fill, ui } from '../words.ts';
import { CLAUSE_LABELS, forCard, HOLDER_NAMES, moneyGap, NAME, REST, SHORT_HOLDER_NAMES } from './shared.ts';
import './sandbox.css';

type Term = keyof DealTerms;

interface State {
  terms: DealTerms;
  /** The contract term changed last, or null on the lesson deal's own wording. */
  lastTerm: Exclude<Term, 'salePriceM'> | null;
  /** The control used last, which may also be the sale price. */
  lastUsed: Term | null;
  /** The sale price has been changed since the start or the last reset. */
  priceChanged: boolean;
}

const START: State = { terms: LESSON_DEAL, lastTerm: null, lastUsed: null, priceChanged: false };

const LABELS: TermLabels = {
  less: ui['sandbox.lower'],
  more: ui['sandbox.higher'],
  salePrice: ui['sandbox.salePriceM'],
  safeCap: ui['sandbox.safeCapM'],
  noCap: ui['sandbox.noCap'],
  pool: ui['sandbox.poolPct'],
  absorbedBy: {
    label: ui['sandbox.poolAbsorbedBy'],
    existing: ui['sandbox.poolAbsorbedBy.existing'],
    everyone: ui['sandbox.poolAbsorbedBy.everyone'],
  },
  preference: {
    label: ui['sandbox.preferenceMultiple'],
    one: ui['sandbox.preferenceMultiple.1'],
    two: ui['sandbox.preferenceMultiple.2'],
  },
  participating: {
    label: ui['sandbox.participating'],
    no: ui['sandbox.participating.no'],
    yes: ui['sandbox.participating.yes'],
  },
};

const ZERO_REASONS = {
  noSale: ui['sandbox.result.nothingToSplit'],
  preferencesUseItAll: ui['sandbox.result.preferencesUseAll'],
};

const price = (n: number) => `$${n}M`;

function results(terms: DealTerms) {
  const { usdM, founderZeroReason } = payout(terms);
  return { usdM, text: formatSplit(usdM, terms.salePriceM), founderZeroReason };
}

/** True when only the sale price can differ from the lesson deal. */
function hasLessonTerms(terms: DealTerms): boolean {
  return (Object.keys(LESSON_DEAL) as Term[]).every((key) => key === 'salePriceM' || terms[key] === LESSON_DEAL[key]);
}

/**
 * Sets the founders' amount beside what the lesson deal's terms give at the same sale price, so moving
 * the price moves both. Null on those terms themselves, where there is nothing to compare.
 */
function compare(terms: DealTerms) {
  if (hasLessonTerms(terms)) return null;
  const lesson = results({ ...LESSON_DEAL, salePriceM: terms.salePriceM });
  const now = results(terms);
  if (lesson.text.founders === now.text.founders) {
    return { tick: undefined, short: undefined, sentence: ui['sandbox.result.same'], spoken: ui['sandbox.result.same'] };
  }
  const [a, b] = [lesson.usdM.founders, now.usdM.founders];
  const gap = formatGap(a, b, 'usd') === formatGap(0, 0, 'usd') ? ui['sandbox.little'] : moneyGap(a, b);
  const less = b < a;
  const short = fill(ui[less ? 'lesson.loss' : 'lesson.gain'], { gap });
  return {
    tick: { value: a, label: `${ui['sandbox.tick.lesson']}: ${lesson.text.founders}` },
    short,
    sentence: fill(ui[less ? 'sandbox.result.less' : 'sandbox.result.more'], { gap }),
    spoken: fill(ui['sandbox.result.spoken'], { gap: short }),
  };
}

/**
 * Keeps the control in use where it is on screen when the panels above it change height.
 * Not every browser does this by itself.
 */
function useSteadyControl() {
  const used = useRef<Element | null>(null);
  const held = useRef<{ control: Element; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!held.current) return;
    const { control, top } = held.current;
    held.current = null;
    scrollBy(0, control.getBoundingClientRect().top - top);
  });

  return {
    note: (event: Event) => (used.current = event.target as Element),
    hold() {
      const control = used.current;
      if (control) held.current = { control, top: control.getBoundingClientRect().top };
    },
  };
}

export function Sandbox() {
  const [{ terms, lastTerm, lastUsed, priceChanged }, setState] = useState(START);
  const [spoken, setSpoken] = useState({ count: 0, text: '' });
  const [changes, setChanges] = useState(0);
  const steady = useSteadyControl();
  const isPhone = useStacked();
  const isWide = useWide();
  // Two columns of amounts have no room for the long names here.
  const isNarrow = useSmallLaptop();
  const saidAside = useRef<string | undefined>(undefined);

  const { usdM, text, founderZeroReason } = results(terms);
  const { pct, safeConvertsAt } = ownership(terms);
  const shares = formatShares(pct);
  const clause = activeClause(terms, lastTerm ?? 'participating')!;
  const lit = lastTerm !== null;
  const outcome = compare(terms);
  const zeroReason = founderZeroReason && ZERO_REASONS[founderZeroReason];
  // The words for the lesson deal's own terms, which hold at any sale price.
  const onLessonTerms =
    terms.salePriceM === LESSON_DEAL.salePriceM
      ? ui['sandbox.start']
      : fill(ui['sandbox.lessonTerms'], { price: price(terms.salePriceM) });

  const capNote = terms.safeCapM !== null && safeConvertsAt === 'seriesAPrice' ? ui['sandbox.result.capTooHigh'] : undefined;
  const noPool = terms.poolPct === 0 ? ui['sandbox.noPoolNote'] : undefined;
  const notes = {
    salePriceM: priceChanged ? ui['sandbox.salePriceNote'] : undefined,
    safeCapM: capNote,
    poolAbsorbedBy: ui['sandbox.poolAbsorbedByNote'],
  };

  // The note that explains the latest change, if there is one.
  const aside =
    lastUsed === 'poolPct' ? noPool
    : lastUsed === 'safeCapM' ? notes.safeCapM
    : lastUsed === 'salePriceM' ? notes.salePriceM
    : undefined;

  // One short message once the terms rest. A note is read once, when it is news.
  useEffect(() => {
    if (changes === 0) return;
    const timer = setTimeout(() => {
      const isNews = aside !== saidAside.current;
      saidAside.current = aside;
      const amount = fill(ui['sandbox.result.update'], { price: price(terms.salePriceM), amount: text.founders });
      const more = zeroReason ?? (isNews ? aside : undefined) ?? (outcome ? outcome.spoken : onLessonTerms);
      setSpoken(({ count }) => ({ count: count + 1, text: `${amount} ${more}` }));
    }, REST);
    return () => clearTimeout(timer);
  }, [changes]);

  function show(next: State) {
    steady.hold();
    setState(next);
    setChanges((n) => n + 1);
  }

  const bar = {
    values: usdM,
    text,
    names: isNarrow ? SHORT_HOLDER_NAMES : HOLDER_NAMES,
    max: terms.salePriceM,
    asks: 'founders',
    outOf: fill(ui['lesson.outOf.usd'], { price: price(terms.salePriceM) }),
    everyone: fill(ui['common.whoGets'], { price: price(terms.salePriceM) }),
  } as const;
  const contract = (
    <>
      {isWide ? (
        <p class="sandbox-about">{aside ?? (lit && ui['sandbox.phrase'])}</p>
      ) : (
        lit && <p class="sandbox-last">{ui['sandbox.phrase']}</p>
      )}
      <ClauseCard clause={forCard(clause)} lit={lit} labels={CLAUSE_LABELS} />
      <p class="sandbox-plain">{clause.plain}</p>
      <p>{clause.effect}</p>
    </>
  );
  // A panel of its own on a phone, and the foot of the money panel elsewhere.
  const OwnsTitle = isPhone ? 'h2' : 'h3';
  const owns = (
    <section class={isPhone ? 'sandbox-owns frame-panel' : 'sandbox-owns'}>
      <OwnsTitle id="sandbox-owns">{ui['sandbox.ownership']}</OwnsTitle>
      <ul aria-labelledby="sandbox-owns">
        {HOLDERS.map((id) => (
          <li key={id}>
            {SHORT_HOLDER_NAMES[id]} <span>{shares[id]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
  const reset = { label: ui['sandbox.reset'], onClick: () => show(START) };

  // On a phone the terms come right after a short money panel, and the contract after the terms. The
  // order changes in the page itself, not only in the styles, so reading and Tab follow what is seen.
  return (
    <div class="sandbox" onClickCapture={steady.note} onInputCapture={steady.note}>
      <Frame
        name={NAME}
        skip={{ label: ui['common.home'], href: toHash({ screen: 'home' }) }}
        heading={ui['sandbox.title']}
        intro={ui['sandbox.intro']}
        paperLabel={ui['common.contract']}
        paper={!isPhone && contract}
        moneyLabel={ui['common.money']}
        money={
          <>
            {/* Nothing to say yet on a phone, where the room goes to the first control. */}
            {(lastUsed || !isPhone) && (
              <p class="sandbox-summary">
                {zeroReason && `${zeroReason} `}
                {outcome ? outcome.sentence : onLessonTerms}
              </p>
            )}
            <PayoutBar {...bar} before={outcome?.tick} change={outcome?.short} quiet />
            {!isPhone && owns}
            {/* The contract is further down on a phone, so its phrase comes along, next to the terms. */}
            {isPhone && lit && (
              <p class="sandbox-phrase">
                {ui['sandbox.phrase']}
                <mark key={clause.cause} class="lit">
                  {clause.cause}
                </mark>
              </p>
            )}
            <p class="sr-only" role="status">
              {/* A new key, so that the same words are read again after another change. */}
              {spoken.text && <span key={spoken.count}>{spoken.text}</span>}
            </p>
          </>
        }
        pinned={
          <div class={zeroReason ? 'sandbox-pinned is-zero' : 'sandbox-pinned'}>
            <PayoutBar
              {...bar}
              compact
              names={SHORT_HOLDER_NAMES}
              cause={lit ? clause.cause : undefined}
              outOf={outcome ? (outcome.tick?.label ?? ui['sandbox.sameAsLesson']) : bar.outOf}
            />
            {zeroReason && <p>{zeroReason}</p>}
          </div>
        }
        controls={
          <>
            <h2 class="sandbox-terms">{ui['sandbox.terms']}</h2>
            <TermControls
              terms={terms}
              // On a wide window the notes are in the contract panel, so nothing moves when one comes.
              notes={isWide ? {} : notes}
              poolChoiceOff={noPool && isWide ? ui['sandbox.noPoolShort'] : noPool}
              quietNotes
              labels={LABELS}
              money={price}
              percent={formatPct}
              onChange={(next, term) =>
                show({
                  terms: next,
                  lastTerm: term === 'salePriceM' ? lastTerm : term,
                  lastUsed: term,
                  priceChanged: priceChanged || term === 'salePriceM',
                })
              }
            />
          </>
        }
        main={isPhone ? undefined : { ...reset, quiet: true }}
        footer={ui['common.footer']}
      >
        {isPhone && (
          <>
            {/* Not the frame's own button, because the contract comes after it. */}
            <button type="button" class="main-button is-quiet" onClick={reset.onClick}>
              {reset.label}
            </button>
            <section class="frame-panel frame-paper">
              <h2>{ui['common.contract']}</h2>
              {contract}
            </section>
            {owns}
          </>
        )}
      </Frame>
    </div>
  );
}
