import { useEffect, useState } from 'preact/hooks';

/** The width up to which the panels are stacked. tokens.css and main.tsx use the same one. */
const STACKED = '(max-width: 47.99em)';

/** True while the panels are stacked, as on a phone. */
export function useStacked(): boolean {
  const [query] = useState(() => matchMedia(STACKED));
  const [stacked, setStacked] = useState(query.matches);
  useEffect(() => {
    const read = () => setStacked(query.matches);
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);
  return stacked;
}
