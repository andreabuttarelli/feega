const ESCAPE_KEY = 'Escape';

export type OpenPanel = {
  close: () => void;
  back?: () => boolean;
  inside?: () => Element | null;
  ignore?: () => (Element | null)[];
};

type Held = { panel: OpenPanel; focus: Element | null };

let held: Held[] = [];

function escape(event: KeyboardEvent) {
  const top = held.at(-1);
  if (event.key !== ESCAPE_KEY || !top) {
    return;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  if (top.panel.back?.()) {
    return;
  }
  release(top);
  top.panel.close();
  top.focus instanceof HTMLElement && top.focus.isConnected && top.focus.focus();
}

function pressed(event: PointerEvent) {
  const target = event.target as Node;
  for (const one of [...held]) {
    const root = one.panel.inside?.() ?? null;
    const keep = [root, ...(one.panel.ignore?.() ?? [])].some((element) => element?.contains(target));
    if (!root || keep) {
      continue;
    }
    release(one);
    one.panel.close();
  }
}

function listen() {
  window.addEventListener('keydown', escape, true);
  window.addEventListener('pointerdown', pressed, true);
}

function unlisten() {
  window.removeEventListener('keydown', escape, true);
  window.removeEventListener('pointerdown', pressed, true);
}

function release(one: Held) {
  held = held.filter((each) => each !== one);
  held.length === 0 && unlisten();
}

export function closeAllPanels() {
  for (const one of [...held]) {
    release(one);
    one.panel.close();
  }
}

export function holdOpen(panel: OpenPanel): () => void {
  closeAllPanels();
  const one: Held = { panel, focus: document.activeElement };
  held.length === 0 && listen();
  held = [...held, one];

  return () => held.includes(one) && release(one);
}
