type Settling = { appUp: Promise<unknown>; wait: (ms: number) => Promise<void>; settle: () => void };

type Page = Pick<EventTarget, 'addEventListener'> & { visibilityState: string };

export const APP_QUIET_MS = 120_000;

const HIDDEN = 'hidden';

export async function settleOnceAppRuns({ appUp, wait, settle }: Settling) {
  try {
    await appUp;
  } catch {
    return;
  }

  await wait(APP_QUIET_MS);
  settle();
}

export function clearWhenHidden(page: Page, clear: () => void) {
  page.addEventListener('visibilitychange', () => (page.visibilityState === HIDDEN ? clear() : undefined));
}
