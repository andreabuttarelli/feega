import type { DiagramDeps } from './diagrams';

const ANY = '.code[data-lang="mermaid"]';

export function lazyDiagrams(node: HTMLElement, deps: DiagramDeps) {
  let live: { destroy: () => void } | null = null;
  let loading = false;
  let gone = false;

  const look = () => {
    if (loading || !node.querySelector(ANY)) {
      return;
    }
    loading = true;
    watcher.disconnect();
    void import('./diagrams').then(({ diagrams }) => {
      live = gone ? null : diagrams(node, deps);
    });
  };

  const watcher = new MutationObserver(look);
  watcher.observe(node, { childList: true, subtree: true });
  look();

  return {
    destroy() {
      gone = true;
      watcher.disconnect();
      live?.destroy();
    }
  };
}
