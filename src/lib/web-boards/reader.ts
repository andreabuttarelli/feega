type PanelWindow = Window & { acquireVsCodeApi?: () => { postMessage: (message: unknown) => void } };

const withoutHost = () => ((window as PanelWindow).acquireVsCodeApi ??= () => ({ postMessage: () => undefined }));

export async function loadReader() {
  withoutHost();

  return (await import('../../../inspect/src/webview/BoardReader.svelte')).default;
}

export async function loadPeople() {
  return { Avatars: (await import('../../../inspect/src/webview/PeerAvatars.svelte')).default };
}

export async function loadPanel() {
  withoutHost();
  const [{ default: Desk }, state] = await Promise.all([import('../../../inspect/src/webview/BoardDesk.svelte'), import('../../../inspect/src/webview/boards-state.svelte')]);

  return { Desk, changed: state.boardsChanged, flush: state.flushBoards, drop: state.removeItems, rename: state.renameBoard, reveal: state.revealItem, moved: state.peerMoved };
}
