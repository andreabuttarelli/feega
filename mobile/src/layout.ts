import { PHONE_MAX_PX, Pointer, ShellLayout, chatWidthFor, shellLayoutOf } from '../../packages/desktop-ui/src/shell';

export { Pointer, ShellLayout };

export enum Size {
  Phone = 'phone',
  Medium = 'medium',
  Wide = 'wide'
}

export enum Nav {
  Bottom = 'bottom',
  Sidebar = 'sidebar'
}

export enum Column {
  Form = 560,
  List = 720,
  Grid = 1080
}

export const MEDIUM_FROM = PHONE_MAX_PX + 1;
export const WIDE_FROM = 900;
const FALLBACK_HEIGHT = 1000;

export const LAYOUT: Record<Size, { columns: number; twoPane: boolean; nav: Nav; mode: ShellLayout }> = {
  [Size.Phone]: { columns: 1, twoPane: false, nav: Nav.Bottom, mode: ShellLayout.Phone },
  [Size.Medium]: { columns: 2, twoPane: true, nav: Nav.Sidebar, mode: ShellLayout.Desktop },
  [Size.Wide]: { columns: 3, twoPane: true, nav: Nav.Sidebar, mode: ShellLayout.Desktop }
};

export const sizeOf = (width: number, height = FALLBACK_HEIGHT, pointer = Pointer.Coarse): Size => {
  if (width <= 0 || shellLayoutOf({ width, height, pointer }) === ShellLayout.Phone) {
    return Size.Phone;
  }

  return width >= WIDE_FROM ? Size.Wide : Size.Medium;
};

export const layoutFor = (width: number, height = FALLBACK_HEIGHT, pointer = Pointer.Coarse) => {
  const size = sizeOf(width, height, pointer);

  return { size, width, height, chatWidth: chatWidthFor(width, null), ...LAYOUT[size] };
};
