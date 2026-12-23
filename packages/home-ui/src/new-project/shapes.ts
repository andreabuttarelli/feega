import { RequestKind, SampleShape, type DashData, type Item, type Look } from './model';

const SHAPE_OF: Record<RequestKind, SampleShape> = {
  [RequestKind.Site]: SampleShape.Page,
  [RequestKind.Blog]: SampleShape.Page,
  [RequestKind.Dashboard]: SampleShape.Dashboard,
  [RequestKind.App]: SampleShape.App,
  [RequestKind.Shop]: SampleShape.Shop
};

export const shapeOf = (kind: RequestKind) => SHAPE_OF[kind];

export const BAKERY_DASH: DashData = {
  bars: [38, 56, 44, 72, 60, 88, 70],
  head: ['Order', 'Customer', 'Total'],
  rows: [
    ['#1042', 'Lena', '38 euro'],
    ['#1041', 'Marco', '112 euro'],
    ['#1040', 'Ines', '24 euro'],
    ['#1039', 'Tom', '67 euro']
  ]
};

const GENERIC_DASH: DashData = {
  bars: [30, 46, 40, 64, 58, 80, 66],
  head: ['Name', 'Status', 'Amount'],
  rows: [
    ['Alpha', 'Done', '120'],
    ['Beta', 'Open', '86'],
    ['Gamma', 'Open', '41'],
    ['Delta', 'Done', '73']
  ]
};

const GENERIC_STATS: Item[] = [
  { title: '1,284', line: 'This week' },
  { title: '92%', line: 'On track' },
  { title: '17', line: 'Need a look' }
];

type Content = Pick<Look, 'nav' | 'section' | 'items' | 'button'>;

const APP: Content = {
  nav: ['Today', 'Upcoming', 'Done'],
  section: 'Today',
  button: 'New task',
  items: [
    { title: 'Plan the week', line: '9:00' },
    { title: 'Call the supplier', line: '11:30' },
    { title: 'Review the draft', line: '15:00' }
  ]
};

const SHOP: Content = {
  nav: ['Shop', 'Journal', 'Cart'],
  section: 'New in',
  button: 'Shop now',
  items: [
    { title: 'Stoneware mug', line: '24 euro' },
    { title: 'Linen towel', line: '18 euro' },
    { title: 'Oak tray', line: '42 euro' }
  ]
};

const dashOf = (look: Look) => look.dash ?? GENERIC_DASH;

const statsOf = (look: Look) => (look.shape === SampleShape.Dashboard ? look.items : GENERIC_STATS);

export const shaped = (look: Look, kind: RequestKind): Look => {
  const shape = SHAPE_OF[kind];
  if (shape === SampleShape.Dashboard) {
    return { ...look, shape, dash: dashOf(look), items: statsOf(look) };
  }
  if (shape === SampleShape.App) {
    return { ...look, ...APP, shape, dash: null };
  }
  if (shape === SampleShape.Shop) {
    return { ...look, ...SHOP, shape, dash: null };
  }

  return { ...look, shape, dash: null };
};
