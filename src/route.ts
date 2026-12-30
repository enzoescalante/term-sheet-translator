export type LessonId = 1 | 2 | 3;
export type Step = 'guess' | 'reveal' | 'why';
export type Route =
  | { screen: 'home' }
  | { screen: 'lesson'; id: LessonId; step: Step }
  | { screen: 'sandbox' }
  | { screen: 'about' };

/** The screen for an address. An unknown or malformed address goes home. */
export function parseRoute(hash: string): Route {
  const lesson = /^#\/lesson\/([123])\/(guess|reveal|why)$/.exec(hash);
  if (lesson) return { screen: 'lesson', id: Number(lesson[1]) as LessonId, step: lesson[2] as Step };
  if (hash === '#/sandbox') return { screen: 'sandbox' };
  if (hash === '#/about') return { screen: 'about' };
  return { screen: 'home' };
}

export function toHash(route: Route): string {
  if (route.screen === 'lesson') return `#/lesson/${route.id}/${route.step}`;
  return route.screen === 'home' ? '#/' : `#/${route.screen}`;
}

/** Opens a screen and adds it to the browser history. */
export function go(route: Route): void {
  location.hash = toHash(route);
}
