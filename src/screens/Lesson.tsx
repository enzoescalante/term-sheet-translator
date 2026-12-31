import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatGap, formatPct, formatShares, formatSplit } from '../deal/format.ts';
import { ownership } from '../deal/ownership.ts';
import { payout } from '../deal/payout.ts';
import type { DealTerms, HolderId, PerHolder } from '../deal/types.ts';
import { go, toHash, type LessonId, type Step } from '../route.ts';
import { ClauseCard } from '../ui/ClauseCard.tsx';
import { Frame } from '../ui/Frame.tsx';
import { GuessControl } from '../ui/GuessControl.tsx';
import { PayoutBar } from '../ui/PayoutBar.tsx';
import { useStacked } from '../ui/useStacked.ts';
import { activeClause, definitions, fill, lessons, ui } from '../words.ts';
import { lessonDeals, worked, type LessonDeal } from './lessonDeals.ts';
import { CLAUSE_LABELS, forCard, HOLDER_NAMES, moneyGap, NAME, REST, SHORT_HOLDER_NAMES } from './shared.ts';
import './lesson.css';

/** Where the slider is, and the guess the visitor asked to check, if any. */
export interface Guess {
  /** Null until the visitor moves it. Where it starts is not a guess. */
  slider: number | null;
  made: number | null;
}

export interface LessonProps {
  id: LessonId;
  step: Step;
  /** Undefined until the visitor touches the slider or moves on. */
  guess: Guess | undefined;
  onGuess(guess: Guess): void;
}

/** What each holder has under some terms, in the lesson's unit, with the text to print. */
function results(terms: DealTerms, unit: LessonDeal['unit']): { values: PerHolder; text: Record<HolderId, string> } {
  if (unit === 'usd') {
    const { usdM } = payout(terms);
    return { values: usdM, text: formatSplit(usdM, terms.salePriceM) };
  }
  const { pct } = ownership(terms);
  return { values: pct, text: formatShares(pct) };
}

/** The distance between two results, such as "about $2.1M" or "3 points". */
function gapText(a: number, b: number, unit: LessonDeal['unit']): string {
  return unit === 'usd' ? moneyGap(a, b) : formatGap(a, b, unit);
}

const money2 = (n: number) => `$${n.toFixed(2)}M`;

/** A guess within one step of the answer counts as right. */
function howClose(guess: number, answer: number, deal: LessonDeal): string {
  if (Math.abs(guess - answer) <= deal.guess.step + 1e-9) return ui['lesson.result.right'];
  return fill(ui[guess > answer ? 'lesson.result.tooHigh' : 'lesson.result.tooLow'], {
    // To the cent of the amounts on the bar, so the guess, the answer and this line add up.
    offBy: deal.unit === 'usd' ? money2(Math.abs(guess - answer)) : formatGap(guess, answer, deal.unit),
  });
}

/**
 * The message to read aloud once the answer has replaced the question. It waits until the new screen has
 * taken focus, and is empty at any other time, so the same answer is read again after another guess.
 */
function useAnnounced(step: Step, message: string): string {
  const [said, setSaid] = useState('');
  const last = useRef(step);
  useEffect(() => {
    const answered = last.current === 'guess' && step === 'reveal';
    last.current = step;
    setSaid('');
    if (!answered) return;
    const timer = setTimeout(() => setSaid(message), REST);
    return () => clearTimeout(timer);
  }, [step]);
  return said;
}

export function Lesson({ id, step, guess, onGuess }: LessonProps) {
  const deal = lessonDeals[id];
  const words = lessons[id];
  const { asks, unit } = deal;
  const asking = step === 'guess';
  const stacked = useStacked();
  // On a phone the question comes first, because the panels would push it far down the page.
  const askFirst = asking && stacked;

  const known = results(deal.known, unit);
  const changed = results(deal.changed, unit);
  const shown = asking ? known : changed;
  const clause = activeClause(asking ? deal.known : deal.changed, deal.changedKey)!;
  const replaced = asking ? undefined : activeClause(deal.known, deal.changedKey)!.cause;
  const moved = guess?.slider ?? null;
  const slider = moved ?? deal.guess.start;
  const made = guess?.made ?? null;

  const values = {
    ...worked(deal),
    known: known.text[asks],
    answer: changed.text[asks],
    gap: gapText(known.values[asks], changed.values[asks], unit),
    phrase: clause.cause,
  };
  const print = (n: number) => (unit === 'usd' ? money2(n) : formatPct(n));
  const tick = (label: string, value: number, text: string) => ({ value, label: `${label}: ${text}` });
  // Held back until the step whose words explain it.
  const also = step === 'why' && deal.alsoShow ? results(deal.alsoShow, unit) : undefined;

  function show(next: number | null) {
    onGuess({ slider: moved, made: next });
    go({ screen: 'lesson', id, step: 'reveal' });
  }

  const main = {
    guess: { label: ui['lesson.checkGuess'], onClick: () => show(moved) },
    reveal: { label: ui['lesson.seeWhy'], onClick: () => go({ screen: 'lesson', id, step: 'why' }) },
    why: {
      label: words.next,
      onClick: () => go(id === 3 ? { screen: 'sandbox' } : { screen: 'lesson', id: (id + 1) as LessonId, step: 'guess' }),
    },
  }[step];

  const landed = step === 'reveal' && made !== null ? howClose(made, changed.values[asks], deal) : undefined;
  const shownClause = forCard(clause);

  const paper = (
    <>
      {/* The new keys close both lists, which would push the money out of view on a phone. */}
      <LessonWords key={`words ${asking}`} words={words.words} />
      <ClauseCard
        key={`clause ${asking}`}
        clause={{ ...shownClause, document: words.document ?? shownClause.document }}
        lit={!asking}
        labels={CLAUSE_LABELS}
        replaced={replaced}
      />
      {step === 'why' ? (
        <div class="lesson-why">
          <h3 data-arrive>{ui['lesson.why']}</h3>
          <ol>
            {fill(words.why, values)
              .split('\n')
              .map((line) => (
                <li key={line}>{line}</li>
              ))}
          </ol>
        </div>
      ) : (
        <p class={asking ? 'lesson-plain' : 'lesson-plain is-read'}>{words.plain ?? clause.plain}</p>
      )}
    </>
  );

  // On a phone the full bar was on the step before, so the last step needs only a reminder.
  const compact = step === 'why' && stacked;
  const price = `$${deal.known.salePriceM}M`;
  const outOf = fill(ui[`lesson.outOf.${unit}`], { price });
  const change = fill(ui[changed.values[asks] < known.values[asks] ? 'lesson.loss' : 'lesson.gain'], values);
  const said = useAnnounced(step, `${HOLDER_NAMES[asks]} ${changed.text[asks]} ${outOf}, ${change}`);
  const money = (
    <>
      {asking && !askFirst && <p>{fill(words.known, values)}</p>}
      <PayoutBar
        values={shown.values}
        text={shown.text}
        names={compact ? SHORT_HOLDER_NAMES : HOLDER_NAMES}
        max={unit === 'usd' ? deal.known.salePriceM : 100}
        asks={asks}
        outOf={outOf}
        everyone={unit === 'usd' ? fill(ui['common.whoGets'], { price }) : ui['common.whoOwns']}
        change={change}
        before={asking ? undefined : tick(ui['lesson.tick.before'], known.values[asks], known.text[asks])}
        guess={asking || made === null ? undefined : tick(ui['lesson.tick.guess'], made, print(made))}
        alsoShow={also && tick(ui['lesson.tick.everyone'], also.values[asks], also.text[asks])}
        compact={compact}
        quiet
      />
    </>
  );

  const question = (
    <GuessControl
      label={words.question}
      less={ui['lesson.guessLower']}
      more={ui['lesson.guessHigher']}
      {...deal.guess}
      value={slider}
      format={print}
      onChange={(next) => onGuess({ slider: next, made })}
    />
  );
  const notSure = (
    <button type="button" class="link lesson-not-sure" onClick={() => show(null)}>
      {ui['lesson.notSure']}
    </button>
  );

  const shared = {
    name: NAME,
    progress: fill(ui['lesson.progress'], { n: String(id) }),
    skip: { label: ui['common.skipToSandbox'], href: toHash({ screen: 'sandbox' }) },
    heading: ui[`lesson.title.${id}`],
    intro: asking ? words.setup : ui[`lesson.changed.${id}`],
    introRoom: words.setup,
    // In the page from the first step on, because a region that arrives with its message may not be read.
    lead: (
      <p class="sr-only" role="status">
        {said}
      </p>
    ),
    footer: ui['common.footer'],
  };

  if (askFirst) {
    const [start, end] = words.known.split('{known}');
    // The page itself is in this order, so reading aloud and the Tab key follow what is seen.
    return (
      <div class={`lesson lesson-${id}`}>
        <Frame
          {...shared}
          controls={
            <>
              <p class="lesson-before">
                {start}
                <strong>{known.text[asks]}</strong>
                {end}
              </p>
              {question}
              <button type="button" class="main-button" onClick={main.onClick}>
                {main.label}
              </button>
              {notSure}
            </>
          }
        >
          <div class="frame-panels">
            <Panel kind="paper" title={ui['common.contract']}>
              {paper}
            </Panel>
            <Panel kind="money" title={ui['common.money']}>
              {money}
            </Panel>
          </div>
        </Frame>
      </div>
    );
  }

  return (
    <div class={`lesson lesson-${id}${asking ? ' is-asking' : ''}`}>
      <Frame
        {...shared}
        paperLabel={ui['common.contract']}
        paper={paper}
        // On a phone the line under the panels is out of view, so how the guess landed leads the new amount.
        moneyLabel={(stacked && landed) || ui['common.money']}
        money={money}
        controls={asking && question}
        second={asking && notSure}
        takeaway={
          step === 'reveal' && (
            <span class="lesson-result" data-arrive>
              {landed && !stacked && <span>{landed}</span>}{' '}
              <span>{fill(ui[unit === 'usd' ? 'lesson.result.cost' : 'lesson.result.ownership'], values)}</span>
            </span>
          )
        }
        main={main}
      />
    </div>
  );
}

/** The words this lesson leans on, one line each. Closed, it shares the row of the panel's title. */
function LessonWords({ words }: { words: string[] }) {
  return (
    <div class="lesson-words">
      <details>
        <summary>{ui['common.words']}</summary>
        <dl>
          {words.map((word) => {
            const { term, meaning } = definitions[word]!;
            return (
              <div key={word}>
                <dt>{term}</dt> <dd>{meaning}</dd>
              </div>
            );
          })}
        </dl>
      </details>
    </div>
  );
}

/** A panel like the ones in Frame, for the step where the panels follow the question. */
function Panel({ kind, title, children }: { kind: 'paper' | 'money'; title: string; children: ComponentChildren }) {
  return (
    <section class={`frame-panel frame-${kind}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
