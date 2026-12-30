const STORE = 'feega:keyboard-px';
const WAIT_MS = 700;
const SLIDE = { duration: 280, easing: 'cubic-bezier(0.38, 0.7, 0.125, 1)' };
const FIELD = 'textarea, input';

const recall = () => {
  try {
    return Number(localStorage.getItem(STORE)) || 0;
  } catch {
    return 0;
  }
};

const remember = (px: number) => {
  try {
    localStorage.setItem(STORE, String(px));
  } catch {
    return;
  }
};

export function keyboardAhead(measured: () => number) {
  let expected = $state(0);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const forget = () => {
    clearTimeout(timer);
    expected = 0;
  };

  $effect(() => {
    if (measured() > 0) {
      remember(measured());
      forget();
    }
  });
  $effect(() => forget);

  return {
    get px() {
      return measured() || expected;
    },
    focused(e: FocusEvent) {
      if (measured() > 0 || !(e.target as HTMLElement).matches(FIELD) || !window.matchMedia?.('(pointer: coarse)').matches) {
        return;
      }
      clearTimeout(timer);
      expected = recall();
      timer = setTimeout(forget, WAIT_MS);
    },
    left: forget
  };
}

export function slideDock(sheet: HTMLElement, moved: number) {
  if (!moved || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  sheet.querySelector<HTMLElement>('.dock')?.animate?.([{ transform: `translate3d(0, ${moved}px, 0)` }, { transform: 'none' }], SLIDE);
}
