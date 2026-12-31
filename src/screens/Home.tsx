import { useState } from 'preact/hooks';
import { formatGap, formatSplit } from '../deal/format.ts';
import { payout } from '../deal/payout.ts';
import { LESSON_DEAL } from '../deal/types.ts';
import { go, toHash, type LessonId } from '../route.ts';
import { ClauseCard, excerpt } from '../ui/ClauseCard.tsx';
import { Frame } from '../ui/Frame.tsx';
import { PayoutBar } from '../ui/PayoutBar.tsx';
import { useStacked } from '../ui/useStacked.ts';
import { activeClause, fill, ui } from '../words.ts';
import { CLAUSE_LABELS, forCard, HOLDER_NAMES } from './shared.ts';
import './pages.css';

const LESSONS: readonly LessonId[] = [1, 2, 3];
const FIRST = { screen: 'lesson', id: 1, step: 'guess' } as const;

const PRICE = `$${LESSON_DEAL.salePriceM}M`;

/** The deal with and without the phrase, ready to draw. */
function version(participating: boolean) {
  const terms = { ...LESSON_DEAL, participating };
  const { usdM } = payout(terms);
  return { usdM, text: formatSplit(usdM, terms.salePriceM), clause: activeClause(terms, 'participating')! };
}

const VERSIONS = { no: version(false), yes: version(true) };
/** The longer of the two excerpts, so the switch never moves what is below the contract. */
const ROOM = [excerpt(VERSIONS.no.clause), excerpt(VERSIONS.yes.clause)].sort((a, b) => b.length - a.length)[0];
const GAP = formatGap(VERSIONS.no.usdM.founders, VERSIONS.yes.usdM.founders, 'usd');

/** Where the founders end up under one version, as a line on the bar. */
function mark(id: 'no' | 'yes') {
  const { usdM, text } = VERSIONS[id];
  return { value: usdM.founders, label: `${ui[`home.switch.${id}`]}: ${text.founders}` };
}

export function Home() {
  // Starts on the version that costs the founders, so the picture shows what the headline says.
  const [chosen, setChosen] = useState<'no' | 'yes'>('yes');
  const { usdM, text, clause } = VERSIONS[chosen];
  const stacked = useStacked();
  // On a phone the button comes first, because the end of the picture is below the first view.
  const start = (
    <button type="button" class="main-button" onClick={() => go(FIRST)}>
      {ui['home.start']}
    </button>
  );

  return (
    <div class="home">
      <Frame
        name={{ label: ui['common.siteName'] }}
        heading={fill(ui['home.headline'], { gap: GAP })}
        intro={ui['home.intro']}
        lead={stacked && start}
        paperLabel={ui['common.contract']}
        paper={
          <>
            <fieldset class="home-switch">
              <legend>{fill(ui['home.switchLabel'], { price: PRICE })}</legend>
              <div class="home-options">
                {(['no', 'yes'] as const).map((id) => (
                  <label key={id}>
                    <input type="radio" name="participating" checked={id === chosen} onChange={() => setChosen(id)} />
                    <span class="home-dot" aria-hidden="true" />
                    {ui[`home.switch.${id}`]}
                  </label>
                ))}
              </div>
            </fieldset>
            <ClauseCard clause={{ ...forCard(clause), document: ui['home.clauseNote'] }} lit labels={CLAUSE_LABELS} room={ROOM} />
          </>
        }
        moneyLabel={ui['common.money']}
        money={
          <PayoutBar
            values={usdM}
            text={text}
            names={HOLDER_NAMES}
            max={LESSON_DEAL.salePriceM}
            asks="founders"
            outOf={fill(ui['lesson.outOf.usd'], { price: PRICE })}
            everyone={fill(ui['common.whoGets'], { price: PRICE })}
            change={fill(ui['lesson.loss'], { gap: GAP })}
            // The other version is always marked, so the switch has something to be compared with.
            before={chosen === 'yes' ? mark('no') : undefined}
            alsoShow={chosen === 'no' ? mark('yes') : undefined}
          />
        }
        footer={ui['common.footer']}
      >
        {/* Not the frame's own button, because the lessons come after it. */}
        <div class="frame-action">
          <p class="frame-takeaway">{ui[`home.effect.${chosen}`]}</p>
          {!stacked && start}
        </div>
        <section class="home-lessons">
          <h2>{ui['home.lessons']}</h2>
          <ol>
            {LESSONS.map((id) => (
              <li key={id}>
                <a class="link" href={toHash({ ...FIRST, id })}>
                  {id}. {ui[`lesson.title.${id}`]}
                </a>
                <p>{ui[`home.lesson.${id}`]}</p>
              </li>
            ))}
          </ol>
          <p class="home-more">
            <a class="link" href={toHash({ screen: 'sandbox' })}>
              {ui['home.sandbox']}
            </a>
            <a class="link" href={toHash({ screen: 'about' })}>
              {ui['about.title']}
            </a>
          </p>
        </section>
      </Frame>
    </div>
  );
}
