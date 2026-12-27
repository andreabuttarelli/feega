export const NOTICE_FADE_MS = 6000;

export function noticeFade(onFade: () => void, ms = NOTICE_FADE_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting = false;
  let held = false;

  const arm = () => {
    clearTimeout(timer);
    timer = held ? undefined : setTimeout(onFade, ms);
  };

  return {
    start() {
      waiting = true;
      arm();
    },
    stop() {
      waiting = false;
      clearTimeout(timer);
    },
    hold() {
      held = true;
      clearTimeout(timer);
    },
    release() {
      held = false;
      waiting && arm();
    }
  };
}
