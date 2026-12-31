import { useEffect, useState } from 'preact/hooks';

/** The width up to which the panels are stacked. tokens.css and main.tsx use the same one. */
const STACKED = '(max-width: 47.99em)';

/** The width from which the sandbox puts its terms in a row under the panels. sandbox.css uses the same one. */
const WIDE = '(min-width: 64em)';

/** A laptop too narrow for the long names of the holders in two columns, beside the largest amounts. */
const SMALL_LAPTOP = '(min-width: 64em) and (max-width: 79.99em)';

/** The windows in which every page is one steady screen. The styles for it use the same ones. */
const STEADY = '(min-width: 64em) and (min-height: 40em)';

function useMedia(media: string): boolean {
  const [query] = useState(() => matchMedia(media));
  const [matches, setMatches] = useState(query.matches);
  useEffect(() => {
    const read = () => setMatches(query.matches);
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return matches;
}

/** True while the panels are stacked, as on a phone. */
export const useStacked = () => useMedia(STACKED);

/** True on a laptop or a desktop, and on a tablet turned on its side. */
export const useWide = () => useMedia(WIDE);

export const useSmallLaptop = () => useMedia(SMALL_LAPTOP);

/** True where a page holds still, and only a panel that was opened scrolls. */
export const useSteady = () => useMedia(STEADY);
