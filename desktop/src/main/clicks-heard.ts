export enum Answer {
  Changed = 'changed',
  Nothing = 'nothing'
}

export type HeardClick = { on: string; x: number; y: number; answer: Answer; drew: boolean };

type Ports = { clicked: (click: HeardClick) => void; accept?: (event: Event) => boolean };

const ANSWER_MS = 700;
const PERCENT = 100;
const CLICKABLE = 'button, a[href], [role=button], [role=tab], [role=radio], [role=menuitem], [role=option]';
const NOTHING_TO_DO = ':disabled, [aria-disabled=true], [aria-checked=true], [aria-selected=true], [aria-current], [aria-pressed=true]';

const share = (at: number, whole: number) => Math.round((at / Math.max(whole, 1)) * PERCENT);

export function hearClicks(win: Window & typeof globalThis, { clicked, accept = (event) => event.isTrusted }: Ports) {
  function pressed(event: PointerEvent) {
    const target = (event.target as Element | null)?.closest?.(CLICKABLE);
    if (!accept(event) || !target || target.matches(NOTHING_TO_DO)) {
      return;
    }
    const place = { on: target.getAttribute('role') ?? target.localName, x: share(event.clientX, win.innerWidth), y: share(event.clientY, win.innerHeight) };
    let drew = false;
    const answered = new Set<Node>();
    const byItself = new Set<Node>();
    let seen = answered;
    const watching = new win.MutationObserver((changes) => changes.forEach(({ target: changed }) => seen.add(changed)));
    watching.observe(win.document, { subtree: true, childList: true, attributes: true, characterData: true });
    win.requestAnimationFrame(() => (drew = true));
    win.setTimeout(() => (seen = byItself), ANSWER_MS);
    win.setTimeout(() => {
      watching.disconnect();
      const answer = [...answered].some((node) => !byItself.has(node)) ? Answer.Changed : Answer.Nothing;
      clicked({ ...place, answer, drew });
    }, ANSWER_MS * 2);
  }

  win.addEventListener('pointerdown', pressed, { capture: true, passive: true });
}
