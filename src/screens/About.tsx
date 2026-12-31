import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { go, toHash } from '../route.ts';
import { Frame } from '../ui/Frame.tsx';
import { useSteady } from '../ui/useStacked.ts';
import { about, clauses, fill, ui } from '../words.ts';
import { NAME, writeDate } from './shared.ts';
import './pages.css';

/** The only place that holds the project's address. */
const REPOSITORY = 'https://github.com/enzoescalante/term-sheet-translator';

const LICENSES = {
  code: 'https://www.apache.org/licenses/LICENSE-2.0',
  words: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
};

/** An item with its first words, the thing left out, in bold. The rest explains it. */
function LeftOut({ item }: { item: string }) {
  const [name] = item.split(/, | \(/);
  return (
    <li>
      <strong>{name}</strong>
      {item.slice(name!.length)}
    </li>
  );
}

const PARTS: { id: string; title: string; content: ComponentChildren }[] = [
  {
    id: 'left-out',
    title: ui['about.leftOut']!,
    content: (
      <ul class="about-left-out">
        {about.leftOut.map((item) => (
          <LeftOut key={item} item={item} />
        ))}
      </ul>
    ),
  },
  {
    id: 'assumptions',
    title: ui['about.assumptions']!,
    content: (
      <ul class="about-list">
        {about.assumptions.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    ),
  },
  {
    id: 'forms',
    title: ui['about.forms']!,
    content: (
      <>
        <p>{ui['about.formsIntro']}</p>
        <ul class="about-forms">
          {clauses.map(({ id, official, checkedOn }) => (
            <li key={id}>
              <strong>{ui[`about.form.${id}`]}</strong>
              <a class="link" href={official.url}>
                {official.name}
              </a>
              <span>{fill(ui['about.formChecked'], { date: writeDate(checkedOn) })}</span>
            </li>
          ))}
        </ul>
      </>
    ),
  },
  { id: 'tested', title: ui['about.howTested']!, content: <p>{about.howTested}</p> },
  {
    id: 'license',
    title: ui['about.license']!,
    content: (
      <>
        <p>
          {ui['about.licenseCode']} {ui['about.licenseWords']}
        </p>
        <p class="about-links">
          <a class="link" href={LICENSES.code}>
            {ui['about.licenseCodeLink']}
          </a>
          <a class="link" href={LICENSES.words}>
            {ui['about.licenseWordsLink']}
          </a>
        </p>
      </>
    ),
  },
  {
    id: 'report',
    title: ui['about.report']!,
    content: (
      <>
        <p>{about.reportMistake}</p>
        <a class="link" href={`${REPOSITORY}/issues`}>
          {ui['about.reportLink']}
        </a>
      </>
    ),
  },
];

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="about-section">
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

/** Where each key goes from part `at`, around both ends of the list. */
const MOVES: Record<string, (at: number) => number> = {
  ArrowDown: (at) => (at + 1) % PARTS.length,
  ArrowUp: (at) => (at + PARTS.length - 1) % PARTS.length,
  Home: () => 0,
  End: () => PARTS.length - 1,
};

/** One part at a time, beside a list of them all, so that the page never has to scroll. */
function OneAtATime() {
  const [chosen, setChosen] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent) {
    const move = MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    const next = move(chosen);
    setChosen(next);
    (list.current!.children[next] as HTMLElement).focus();
  }

  return (
    <>
      <div class="about-list-of-parts" role="tablist" aria-orientation="vertical" aria-label={ui['about.title']} ref={list} onKeyDown={onKeyDown}>
        {PARTS.map(({ id, title }, i) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`about-tab-${id}`}
            aria-controls={`about-page-${id}`}
            aria-selected={i === chosen}
            tabIndex={i === chosen ? 0 : -1}
            onClick={() => setChosen(i)}
          >
            {title}
          </button>
        ))}
      </div>
      {PARTS.map(({ id, title, content }, i) => (
        <div
          key={id}
          class="about-page"
          role="tabpanel"
          id={`about-page-${id}`}
          aria-labelledby={`about-tab-${id}`}
          tabIndex={0}
          hidden={i !== chosen}
        >
          <Section title={title}>{content}</Section>
        </div>
      ))}
    </>
  );
}

export function About() {
  const steady = useSteady();
  return (
    <div class={steady ? 'about about-steady' : 'about'}>
      <Frame
        name={NAME}
        skip={{ label: ui['common.home'], href: toHash({ screen: 'home' }) }}
        heading={ui['about.title']}
        intro={ui['about.intro']}
        main={{ label: ui['home.start'], onClick: () => go({ screen: 'lesson', id: 1, step: 'guess' }) }}
        footer={ui['common.footer']}
      >
        {steady ? (
          <OneAtATime />
        ) : (
          PARTS.map(({ id, title, content }) => (
            <Section key={id} title={title}>
              {content}
            </Section>
          ))
        )}
      </Frame>
    </div>
  );
}
