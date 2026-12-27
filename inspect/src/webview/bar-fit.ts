export enum BarOpen {
  Menu = 'menu',
  Rest = 'rest',
  Edit = 'edit'
}

export type Placed = { id: string; top: number; left: number; right: number };

export const spilled = (placed: Placed[], room: number): string[] => placed.filter((one) => one.top > 0 || one.left < 0 || one.right > room).map((one) => one.id);

export type SizedTab = { id: string; width: number };

const ICON_TAB = 40;
const TAB_GAP = 4;
const REST_BUTTON = 36;

export function fittedTabs(tabs: SizedTab[], active: string, room: number): { small: string[]; rest: string[] } {
  const small: string[] = [];
  const rest: string[] = [];
  const spare = tabs.filter((tab) => tab.id !== active).reverse();
  let taken = tabs.reduce((sum, tab) => sum + tab.width + TAB_GAP, -TAB_GAP);

  for (const tab of spare) {
    if (taken <= room) {
      return { small, rest };
    }
    taken -= Math.max(0, tab.width - ICON_TAB);
    small.push(tab.id);
  }

  for (const tab of spare) {
    if (taken + (rest.length > 0 ? REST_BUTTON : 0) <= room) {
      return { small, rest };
    }
    taken -= Math.min(tab.width, ICON_TAB) + TAB_GAP;
    rest.push(tab.id);
  }

  return { small, rest };
}

const MENU_DROP = 12;

export function underItem(item: Element): { x: number; y: number } {
  const box = item.getBoundingClientRect();

  return { x: box.left, y: box.bottom + MENU_DROP };
}
