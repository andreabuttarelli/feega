import { EMPTY_PANELS, type Panels } from './chat-panels';

let layout = $state<Panels>(EMPTY_PANELS);
let insets = $state({ left: 0, right: 0 });
let main: string | null = null;
let changed = () => {};
const held = new Set<number>();

export const chatPanels = {
  get layout() {
    return layout;
  },
  get insets() {
    return insets;
  },
  get main() {
    return main;
  },
  setMain(next: string | null) {
    main = next;
  },
  held,
  set(next: Panels) {
    if (next === layout) {
      return;
    }
    layout = next;
    changed();
  },
  inset(next: { left: number; right: number }) {
    if (next.left !== insets.left || next.right !== insets.right) {
      insets = next;
    }
  },
  restore(saved: Panels | undefined, onchange: () => void) {
    layout = saved ?? EMPTY_PANELS;
    changed = onchange;
  }
};
