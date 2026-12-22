export const MENU_HASH = 'menu';

export enum MenuState {
  Open = 'open',
  Closed = 'closed'
}

type Bounds = { x: number; y: number; width: number; height: number };

export type LayerView = { setBounds: (bounds: Bounds) => void; focus: () => void };

export type LayerHost = { attach: () => void; detach: () => void; attached: () => boolean; size: () => number[] };

const NOWHERE: Bounds = { x: 0, y: 0, width: 0, height: 0 };

export function menuLayer(view: LayerView, host: LayerHost, left: () => void = () => undefined) {
  let state = MenuState.Closed;

  const fit = () => {
    const [width, height] = host.size();
    view.setBounds({ x: 0, y: 0, width, height });
  };

  const away = () => {
    view.setBounds(NOWHERE);
    host.detach();
  };

  away();

  return {
    state: () => state,
    resize: () => {
      if (state === MenuState.Open) {
        fit();
      }
    },
    check: () => {
      if (state === MenuState.Closed && host.attached()) {
        left();
        away();
      }
    },
    show: (next: MenuState) => {
      state = next;
      if (next === MenuState.Closed) {
        away();
        return;
      }
      host.attach();
      fit();
      view.focus();
    }
  };
}
