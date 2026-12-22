class IdleObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

globalThis.IntersectionObserver ??= IdleObserver as never;
globalThis.ResizeObserver ??= IdleObserver as never;

const noMotion = () => ({ cancel() {}, finish() {}, pause() {}, play() {}, currentTime: 0, onfinish: null, finished: Promise.resolve() });

Element.prototype.animate ??= noMotion as never;
