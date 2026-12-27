const CHECK_EVERY_MS = 1000;

export function whenParentGone(gone: () => void): void {
  const parent = process.ppid;
  const watch = setInterval(() => {
    if (process.ppid === parent) {
      return;
    }
    clearInterval(watch);
    gone();
  }, CHECK_EVERY_MS);
  watch.unref();
}
