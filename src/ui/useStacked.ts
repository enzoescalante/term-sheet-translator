import { useEffect, useState } from 'preact/hooks';

/** The width up to which the panels are stacked. tokens.css and main.tsx use the same one. */
const STACKED = '(max-width: 47.99em)';

/** The width from which the sandbox puts its terms in a row under the panels. sandbox.css uses the same one. */
const WIDE = '(min-width: 64em)';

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
