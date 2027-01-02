import { EMPTY_PANELS, type Panels } from './chat-panels';

let layout = $state<Panels>(EMPTY_PANELS);
let insets = $state({ left: 0, right: 0 });
let outer = $state(0);
let changed = () => {};
const held = new Set<number>();

export const chatPanels = {
  get layout() {
    return layout;
  },
  get insets() {
    return insets;
  },
  get outer() {
    return outer;
  },
  held,
  set(next: Panels) {
    if (next === layout) {
      return;
    }
    layout = next;
    changed();
  },
  inset(next: { left: number; right: number }, pushed = 0) {
    outer = pushed;
    if (next.left !== insets.left || next.right !== insets.right) {
      insets = next;
    }
  },
  restore(saved: Panels | undefined, onchange: () => void) {
    layout = saved ?? EMPTY_PANELS;
    changed = onchange;
  }
};
