type PanelWindow = Window & { acquireVsCodeApi?: () => { postMessage: (message: unknown) => void } };

export async function loadReader() {
  (window as PanelWindow).acquireVsCodeApi ??= () => ({ postMessage: () => undefined });

  return (await import('../../../inspect/src/webview/BoardReader.svelte')).default;
}
