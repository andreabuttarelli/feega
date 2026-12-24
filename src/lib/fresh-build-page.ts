import { browser, version } from '$app/environment';
import { updated } from '$app/state';
import { Moment, freshBuild, mayReload } from './fresh-build';

const TOUCHES = ['input', 'change', 'drop', 'paste'];

const askAt = (moment: Moment, touched: boolean): Promise<boolean> =>
  mayReload({ path: location.pathname, moment, touched }) ? freshBuild({ check: () => updated.check(), running: version, storage: sessionStorage, reload: () => location.reload() }) : Promise.resolve(true);

const started = browser ? askAt(Moment.Start, false) : Promise.resolve(true);

export async function openOnFreshBuild(): Promise<void> {
  if (!(await started)) {
    await new Promise(() => undefined);
  }
}

export function watchReturn(): { forget: () => void; stop: () => void } {
  let touched = false;
  const touch = () => (touched = true);
  const back = () => void askAt(Moment.Back, touched);
  const shown = () => document.visibilityState === 'visible' && back();
  const restored = (event: PageTransitionEvent) => event.persisted && back();

  TOUCHES.forEach((name) => document.addEventListener(name, touch, true));
  document.addEventListener('visibilitychange', shown);
  window.addEventListener('pageshow', restored);

  return {
    forget: () => (touched = false),
    stop: () => {
      TOUCHES.forEach((name) => document.removeEventListener(name, touch, true));
      document.removeEventListener('visibilitychange', shown);
      window.removeEventListener('pageshow', restored);
    }
  };
}
