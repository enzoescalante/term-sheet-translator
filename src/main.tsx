import { render } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { parseRoute, toHash, type LessonId, type Route } from './route.ts';
import { About } from './screens/About.tsx';
import { Home } from './screens/Home.tsx';
import { Lesson, type Guess } from './screens/Lesson.tsx';
import { Sandbox } from './screens/Sandbox.tsx';
import { fill, ui } from './words.ts';

function title(route: Route): string {
  const site = ui['common.siteName'];
  switch (route.screen) {
    case 'home':
      return site;
    case 'lesson':
      return [ui[`lesson.title.${route.id}`], fill(ui['lesson.progress'], { n: String(route.id) }), site].join(' | ');
    default:
      return `${ui[`${route.screen}.title`]} | ${site}`;
  }
}

/** Moves focus to what is new, and brings it into view. */
function arrive(from: Route, to: Route): void {
  const sameLesson = from.screen === 'lesson' && to.screen === 'lesson' && from.id === to.id;
  const isPhone = matchMedia('(max-width: 47.99em)').matches;

  if (!sameLesson || isPhone) scrollTo(0, 0);
  // On a phone the lit phrase and the new amount share one view that starts at the contract panel.
  // The jump is instant for everyone, so that the slide of the bar is not over before it is in view.
  if (isPhone && to.screen === 'lesson' && to.step !== 'guess') {
    document.querySelector('.frame-paper')!.scrollIntoView();
  }

  // The line that says how the guess landed is below that view, so focus goes to the title over the new amount.
  const isAnswer = isPhone && to.screen === 'lesson' && to.step === 'reveal';
  const target = document.querySelector<HTMLElement>(isAnswer ? '.frame-money h2' : '[data-arrive]') ?? document.querySelector('h1')!;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  // With very large text the target can be below the fold, and focus must never be out of sight.
  if (target.getBoundingClientRect().bottom > innerHeight) target.scrollIntoView();
}

function App() {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  // Guesses live here so that they outlast a screen. They are never stored.
  const [guesses, setGuesses] = useState<Partial<Record<LessonId, Guess>>>({});
  const last = useRef<Route | undefined>(undefined);
  // The address that goes with what is drawn.
  const drawn = useRef(location.hash);

  useEffect(() => {
    const read = () => setRoute(parseRoute(location.hash));
    addEventListener('hashchange', read);
    // The listener starts after the first paint, so the address may have changed already.
    if (location.hash !== drawn.current) read();
    return () => removeEventListener('hashchange', read);
  }, []);

  useLayoutEffect(() => {
    // An unknown address shows the home screen, so give it the home address.
    if (location.hash && location.hash !== toHash(route)) history.replaceState(null, '', toHash(route));
    drawn.current = location.hash;
    document.title = title(route);
    if (last.current) arrive(last.current, route);
    last.current = route;
  }, [route]);

  switch (route.screen) {
    case 'home':
      return <Home />;
    case 'lesson':
      return (
        <Lesson
          key={route.id}
          id={route.id}
          step={route.step}
          guess={guesses[route.id]}
          onGuess={(guess) => setGuesses((all) => ({ ...all, [route.id]: guess }))}
        />
      );
    case 'sandbox':
      return <Sandbox />;
    case 'about':
      return <About />;
  }
}

// Each screen decides where it starts, also after Back.
history.scrollRestoration = 'manual';
render(<App />, document.getElementById('app')!);
