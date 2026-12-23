const LIGHT_AT = 0.6;
const SOLID_AT = 0.4;
const CHANNEL_MAX = 255;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 3;

export const CARD_SHARE = 0.6;

export type Shown = { css: string; html: string; share?: number };

function lightness(colour: string): { light: number; alpha: number } {
  const found = colour.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
  const [r, g, b, alpha = 1] = found;

  return { light: (0.299 * r + 0.587 * g + 0.114 * b) / CHANNEL_MAX, alpha };
}

function groundOf(first: Element | null): 'dark' | 'light' {
  if (!first) {
    return 'dark';
  }
  const style = getComputedStyle(first);
  const fill = lightness(style.backgroundColor);
  if (fill.alpha > SOLID_AT) {
    return fill.light > LIGHT_AT ? 'dark' : 'light';
  }

  return lightness(style.color).light > LIGHT_AT ? 'dark' : 'light';
}

export function sketch(node: HTMLElement, shown: Shown) {
  const root = node.shadowRoot ?? node.attachShadow({ mode: 'open' });
  const paint = (next: Shown) => {
    root.innerHTML = `<style>${next.css}</style><div class="stage" style="display:flex;flex:none;align-items:center;justify-content:center;width:max-content">${next.html}</div>`;
    const stage = root.querySelector<HTMLElement>('.stage')!;
    const first = stage.firstElementChild;
    node.dataset.ground = groundOf(first);
    const box = first?.getBoundingClientRect();
    if (!next.share || !box?.width || !box.height) {
      return;
    }
    const zoom = Math.min((node.clientWidth * next.share) / box.width, (node.clientHeight * next.share) / box.height);
    stage.style.zoom = String(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)));
  };
  paint(shown);

  return { update: paint };
}
