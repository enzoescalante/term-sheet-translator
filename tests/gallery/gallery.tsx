/** @jsxImportSource preact */
import { render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { HOLDERS, LESSON_DEAL, type ClauseId, type DealTerms, type HolderId, type PerHolder } from '../../src/deal/types.ts';
import { ClauseCard } from '../../src/ui/ClauseCard.tsx';
import { Frame } from '../../src/ui/Frame.tsx';
import { GuessControl } from '../../src/ui/GuessControl.tsx';
import { PayoutBar } from '../../src/ui/PayoutBar.tsx';
import { TermControls } from '../../src/ui/TermControls.tsx';
import { AFTER, BEFORE, CLAUSES, CLAUSE_LABELS, FOOTER, NAMES, TERM_LABELS } from './samples.ts';

const money = (n: number) => `$${n}M`;
const cents = (n: number) => (n === 0 ? '$0' : `$${n.toFixed(2)}M`);
const print = (values: PerHolder) =>
  Object.fromEntries(HOLDERS.map((h) => [h, cents(values[h])])) as Record<HolderId, string>;

const shared = {
  progress: 'Lesson 3 of 3',
  skip: { label: 'Skip to sandbox', href: '#sandbox' },
  paperLabel: 'The contract',
  moneyLabel: 'The money',
  footer: FOOTER,
};
const bar = { names: NAMES, max: 15, asks: 'founders', outOf: 'of the $15M sale', everyone: 'How the $15M is split' } as const;

function Lesson({ why }: { why?: boolean }) {
  const [changed, setChanged] = useState(true);
  const values = changed ? AFTER : BEFORE;
  return (
    <Frame
      {...shared}
      heading="The sample company sells for $15M"
      intro="Sample intro: one phrase was added to the contract."
      paper={
        <>
          <ClauseCard clause={CLAUSES.participation} lit={changed} labels={CLAUSE_LABELS} />
          {why && (
            <p>
              Sample explanation: the sample investors are paid back first. Then they also share in what remains,
              alongside the founders and the team.
            </p>
          )}
        </>
      }
      money={
        <PayoutBar
          {...bar}
          values={values}
          text={print(values)}
          change="$2.14M less"
          before={changed ? { value: BEFORE.founders, label: 'Before: $7.65M' } : undefined}
          guess={changed ? { value: 9, label: 'Your guess: $9.00M' } : undefined}
        />
      }
      takeaway={changed ? 'Sample takeaway: this phrase costs these founders $2.14M.' : 'Sample takeaway: the deal before the phrase is added.'}
      main={{ label: changed ? 'Remove the phrase' : 'Add the phrase', onClick: () => setChanged(!changed) }}
    />
  );
}

function Guess() {
  const [guess, setGuess] = useState(7.5);
  return (
    <Frame
      {...shared}
      heading="The sample company sells for $15M"
      intro="Sample intro: one phrase is about to be added."
      paper={<ClauseCard clause={CLAUSES.participation} lit={false} labels={CLAUSE_LABELS} />}
      money={
        <PayoutBar
          {...bar}
          values={BEFORE}
          text={print(BEFORE)}
          guess={{ value: guess, label: `Your guess: ${money(guess)}` }}
        />
      }
      controls={
        <GuessControl
          label="Sample question: how much do the founders get now?"
          less="Less"
          more="More"
          min={0}
          max={15}
          step={0.5}
          value={guess}
          format={money}
          onChange={setGuess}
        />
      }
      main={{ label: 'See what changes', onClick: () => {} }}
    />
  );
}

const CLAUSE_FOR: Record<keyof DealTerms, ClauseId> = {
  safeCapM: 'safeCap',
  poolPct: 'optionPool',
  poolAbsorbedBy: 'optionPool',
  preferenceMultiple: 'preference',
  participating: 'participation',
  salePriceM: 'participation',
};

/** A stand-in for the real math: only the sale price and participation change these amounts. */
function pretend(terms: DealTerms): PerHolder {
  const base = terms.participating ? AFTER : BEFORE;
  return Object.fromEntries(HOLDERS.map((h) => [h, (base[h] * terms.salePriceM) / 15])) as PerHolder;
}

function Sandbox() {
  const [terms, setTerms] = useState(LESSON_DEAL);
  const [changed, setChanged] = useState<keyof DealTerms>('participating');
  const values = pretend(terms);
  const sale = money(terms.salePriceM);
  const props = {
    ...bar,
    values,
    text: print(values),
    max: terms.salePriceM,
    outOf: `of the ${sale} sale`,
    everyone: `How the ${sale} is split`,
  };
  return (
    <Frame
      {...shared}
      progress="Sandbox"
      skip={{ label: 'Back to lesson 1', href: '#lesson' }}
      heading="Sample sandbox: change the terms"
      paper={<ClauseCard clause={CLAUSES[CLAUSE_FOR[changed]]} lit labels={CLAUSE_LABELS} />}
      money={<PayoutBar {...props} />}
      pinned={<PayoutBar {...props} compact cause={CLAUSES[CLAUSE_FOR[changed]].cause} />}
      controls={
        <TermControls
          terms={terms}
          notes={{ safeCapM: 'Sample note: the cap does not change the amounts in this gallery.' }}
          labels={TERM_LABELS}
          money={money}
          percent={(n) => `${n}%`}
          onChange={(next, key) => {
            setTerms(next);
            setChanged(key);
          }}
        />
      }
      takeaway={
        <>
          Last change: <span id="changed">{`${changed} ${terms[changed]}`}</span>
        </>
      }
      main={{ label: 'Reset to the lesson deal', quiet: true, onClick: () => setTerms(LESSON_DEAL) }}
    />
  );
}

function Part({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <section id={id} class="frame-panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

const NOTHING: PerHolder = { founders: 0, team: 0, safe: 0, seriesA: 0 };
const ALL_TO_PREFERENCES: PerHolder = { founders: 0, team: 0, safe: 0.5, seriesA: 2.5 };

function Parts() {
  return (
    <Frame heading="Sample edge cases" intro="Sample intro: the cases that break layouts." footer={FOOTER}>
      <Part id="close" title="Three ticks, each 0.5 apart">
        <PayoutBar
          {...bar}
          values={AFTER}
          text={print(AFTER)}
          before={{ value: 7.5, label: 'Before: $7.50M' }}
          guess={{ value: 8, label: 'Your guess: $8.00M' }}
          alsoShow={{ value: 8.5, label: 'With a 2x preference: $8.50M' }}
        />
      </Part>
      <Part id="close-right" title="Three close ticks near the right end">
        <PayoutBar
          {...bar}
          asks="seriesA"
          values={AFTER}
          text={print(AFTER)}
          before={{ value: 14, label: 'Before: $14.00M' }}
          guess={{ value: 14.5, label: 'Your guess: $14.50M' }}
          alsoShow={{ value: 15, label: 'With a 2x preference: $15.00M' }}
        />
      </Part>
      <Part id="spread" title="Ticks at both ends">
        <PayoutBar
          {...bar}
          asks="safe"
          values={AFTER}
          text={print(AFTER)}
          before={{ value: 0, label: 'Before: $0' }}
          guess={{ value: 15, label: 'Your guess: $15.00M' }}
        />
      </Part>
      <Part id="even" title="Three ticks, evenly spread">
        <PayoutBar
          {...bar}
          asks="team"
          values={AFTER}
          text={print(AFTER)}
          change="$2.85M less"
          before={{ value: 3.75, label: 'Before: $3.75M' }}
          guess={{ value: 7.5, label: 'Your guess: $7.50M' }}
          alsoShow={{ value: 11.25, label: 'With a 2x preference: $11.25M' }}
        />
      </Part>
      <Part id="rises" title="The value rises">
        <PayoutBar
          {...bar}
          asks="safe"
          values={AFTER}
          text={print(AFTER)}
          change="$0.69M more"
          before={{ value: 1.1, label: 'Before: $1.10M' }}
          guess={{ value: 1.5, label: 'Your guess: $1.50M' }}
        />
      </Part>
      <Part id="zero" title="A $0 sale">
        <PayoutBar {...bar} values={NOTHING} text={print(NOTHING)} max={0} outOf="of the $0 sale" everyone="How the $0 is split" />
      </Part>
      <Part id="preferences" title="Founders get nothing">
        <PayoutBar {...bar} values={ALL_TO_PREFERENCES} text={print(ALL_TO_PREFERENCES)} max={3} outOf="of the $3M sale" everyone="How the $3M is split" />
      </Part>
    </Frame>
  );
}

const views = { lesson: () => <Lesson />, why: () => <Lesson why />, guess: Guess, sandbox: Sandbox, parts: Parts };
const asked = new URLSearchParams(location.search).get('view') ?? 'lesson';
const name = asked in views ? (asked as keyof typeof views) : 'lesson';
const View = views[name];
const app = document.getElementById('app')!;
app.dataset.view = name;
render(<View />, app);
