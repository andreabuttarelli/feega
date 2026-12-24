export enum TabIcon {
  Chart = 'chart',
  Table = 'table',
  Report = 'report',
  List = 'list',
  Calculator = 'calculator',
  People = 'people',
  Money = 'money',
  Calendar = 'calendar'
}

export const DEFAULT_TAB_ICON = TabIcon.Chart;

export const tabIconOf = (raw: unknown): TabIcon | undefined => Object.values(TabIcon).find((icon) => icon === raw);
