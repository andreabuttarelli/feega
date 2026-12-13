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
