import './code-blocks.css';
import { highlighted, isHighlightLoaded, loadHighlight } from './code-highlight';
import { grammarOf } from './code-lang';

const PENDING = '.code[data-lang]:not([data-open]):not([data-hl])';
const COPIED_MS = 1200;
const CACHE_MAX = 200;

const cache = new Map<string, string | null>();

const remember = (key: string, html: string | null) => {
  if (cache.size >= CACHE_MAX) {
    cache.delete(cache.keys().next().value!);
  }
  cache.set(key, html);
};

function paint(block: HTMLElement) {
  const source = block.querySelector('code')!;
  const lang = block.dataset.lang!;
  const key = `${lang}\u0000${source.textContent}`;
  const html = cache.has(key) ? cache.get(key)! : highlighted(source.textContent ?? '', lang);
  remember(key, html);
  if (html !== null) {
    source.innerHTML = html;
  }
  block.dataset.hl = '';
}

const pendingIn = (roots: Iterable<Element>): HTMLElement[] => {
  const found = new Set<HTMLElement>();
  for (const root of roots) {
    if (root.matches(PENDING)) {
      found.add(root as HTMLElement);
    }
    root.querySelectorAll<HTMLElement>(PENDING).forEach((block) => found.add(block));
  }

  return [...found];
};

function copy(button: HTMLButtonElement) {
  const text = button.parentElement?.querySelector('code')?.textContent ?? '';
  void navigator.clipboard?.writeText(text);
  button.textContent = 'Copied';
  setTimeout(() => (button.textContent = 'Copy'), COPIED_MS);
}

function fold(button: HTMLButtonElement) {
  const block = button.parentElement!;
  const lines = block.querySelector('code')!.textContent!.split('\n').length;
  const folded = block.toggleAttribute('data-folded');
  button.textContent = folded ? `Show all ${lines} lines` : 'Show less';
}

export function codeBlocks(node: HTMLElement) {
  const onclick = (event: MouseEvent) => {
    const target = event.target as Element;
    const copyButton = target.closest<HTMLButtonElement>('[data-copy]');
    if (copyButton) {
      copy(copyButton);

      return;
    }
    const foldButton = target.closest<HTMLButtonElement>('[data-fold]');
    if (foldButton) {
      fold(foldButton);
    }
  };

  const paintAll = async (blocks: HTMLElement[]) => {
    if (!blocks.length) {
      return;
    }
    if (!isHighlightLoaded()) {
      if (!blocks.some((block) => grammarOf(block.dataset.lang!))) {
        blocks.forEach(paint);

        return;
      }
      await loadHighlight();
    }
    blocks.filter((block) => block.isConnected && !block.hasAttribute('data-hl')).forEach(paint);
  };

  const watcher = new MutationObserver((records) => {
    const added = records.flatMap((record) => [...record.addedNodes].filter((one): one is Element => one instanceof Element));
    void paintAll(pendingIn(added));
  });

  node.addEventListener('click', onclick);
  watcher.observe(node, { childList: true, subtree: true });
  void paintAll(pendingIn([node]));

  return {
    destroy() {
      node.removeEventListener('click', onclick);
      watcher.disconnect();
    }
  };
}
