import type { ComponentChildren } from 'preact';
import { go, toHash } from '../route.ts';
import { Frame } from '../ui/Frame.tsx';
import { about, clauses, fill, ui } from '../words.ts';
import { NAME, writeDate } from './shared.ts';
import './pages.css';

/** The only place that holds the project's address. */
const REPOSITORY = 'https://github.com/enzoescalante/term-sheet-translator';

const LICENSES = {
  code: 'https://www.apache.org/licenses/LICENSE-2.0',
  words: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
};

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="about-section">
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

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

export const About = () => (
  <div class="about">
    <Frame
      name={NAME}
      skip={{ label: ui['common.home'], href: toHash({ screen: 'home' }) }}
      heading={ui['about.title']}
      intro={ui['about.intro']}
      main={{ label: ui['home.start'], onClick: () => go({ screen: 'lesson', id: 1, step: 'guess' }) }}
      footer={ui['common.footer']}
    >
      <Section title={ui['about.leftOut']}>
        <ul class="about-left-out">
          {about.leftOut.map((item) => (
            <LeftOut key={item} item={item} />
          ))}
        </ul>
      </Section>
      <Section title={ui['about.assumptions']}>
        <ul class="about-list">
          {about.assumptions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Section>
      <Section title={ui['about.forms']}>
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
      </Section>
      <Section title={ui['about.howTested']}>
        <p>{about.howTested}</p>
      </Section>
      <Section title={ui['about.license']}>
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
      </Section>
      <Section title={ui['about.report']}>
        <p>{about.reportMistake}</p>
        <a class="link" href={`${REPOSITORY}/issues`}>
          {ui['about.reportLink']}
        </a>
      </Section>
    </Frame>
  </div>
);
