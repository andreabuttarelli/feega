type Source = { isFullScreen: () => boolean; on: (event: string, listener: () => void) => unknown };

export const syncFullScreen = (window: Source, publish: () => void) => {
  window.on('enter-full-screen', publish);
  window.on('leave-full-screen', publish);

  return { on: () => window.isFullScreen() };
};
