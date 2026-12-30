import type { Page } from '@playwright/test';

/**
 * Notes every message that a live region sends to a screen reader. Regions that no style shows count too,
 * because the page should not hold a message that it does not mean to send.
 * Returns a function that waits for the page to settle, then gives what was said since the last call.
 */
export async function listen(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const heard: string[] = ((window as any).heard = []);
    const live = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], output';
    new MutationObserver((changes) => {
      const regions = new Set(
        changes.map(({ target }) => (target instanceof Element ? target : target.parentElement)?.closest(live)),
      );
      for (const region of regions) if (region?.isConnected && region.textContent) heard.push(region.textContent);
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  });
  return async () => {
    await page.waitForTimeout(900);
    return page.evaluate(() => (window as any).heard.splice(0));
  };
}
