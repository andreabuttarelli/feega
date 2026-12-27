export enum BarOpen {
  Menu = 'menu',
  Rest = 'rest',
  Edit = 'edit'
}

export type Placed = { id: string; top: number; left: number; right: number };

export const spilled = (placed: Placed[], room: number): string[] => placed.filter((one) => one.top > 0 || one.left < 0 || one.right > room).map((one) => one.id);
