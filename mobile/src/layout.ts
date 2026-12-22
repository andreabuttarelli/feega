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

export const MEDIUM_FROM = 600;
export const WIDE_FROM = 900;

export const LAYOUT: Record<Size, { columns: number; twoPane: boolean; nav: Nav }> = {
  [Size.Phone]: { columns: 1, twoPane: false, nav: Nav.Bottom },
  [Size.Medium]: { columns: 2, twoPane: false, nav: Nav.Bottom },
  [Size.Wide]: { columns: 3, twoPane: true, nav: Nav.Sidebar }
};

export const sizeOf = (width: number): Size => {
  if (width >= WIDE_FROM) {
    return Size.Wide;
  }

  return width >= MEDIUM_FROM ? Size.Medium : Size.Phone;
};

export const layoutFor = (width: number) => ({ size: sizeOf(width), ...LAYOUT[sizeOf(width)] });
