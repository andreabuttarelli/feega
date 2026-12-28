export { fittedTabs, type SizedTab } from '../../../packages/desktop-ui/src/tabs';

export enum BarOpen {
  Menu = 'menu',
  Rest = 'rest',
  Edit = 'edit'
}

export type Placed = { id: string; top: number; left: number; right: number };

export const spilled = (placed: Placed[], room: number): string[] => placed.filter((one) => one.top > 0 || one.left < 0 || one.right > room).map((one) => one.id);

const MENU_DROP = 12;

export function underItem(item: Element): { x: number; y: number } {
  const box = item.getBoundingClientRect();

  return { x: box.left, y: box.bottom + MENU_DROP };
}
