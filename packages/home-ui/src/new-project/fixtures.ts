import { BAKERY_DASH } from './shapes';
import { Composition, Density, LookKind, LookLayout, SampleShape, Scale, TextCase, type Item, type Look, type Palette } from './model';

export enum Brief {
  Site = 'site',
  Dashboard = 'dashboard'
}

export const NOCTURNE_REQUEST = 'a site for my night train company, Nocturne';

export const DASHBOARD_REQUEST = 'a dashboard to follow the orders of my bakery';

const DASHBOARD_WORDS = /dashboard|admin|analytics|tracker|crm/i;

export const briefOf = (request: string) => (DASHBOARD_WORDS.test(request) ? Brief.Dashboard : Brief.Site);

type Content = { lede: string; nav: string[]; section: string; items: Item[] };

export const CONTENT: Record<Brief, Content> = {
  [Brief.Site]: {
    lede: 'Fourteen sleeper trains across Europe. Board at night, wake up in the city.',
    nav: ['Trains', 'Fares', 'Help'],
    section: 'Tonight',
    items: [
      { title: 'Paris to Vienna', line: 'Departs 21:40, arrives 09:12' },
      { title: 'Berlin to Rome', line: 'Departs 19:55, arrives 10:05' },
      { title: 'Amsterdam to Zurich', line: 'Departs 22:10, arrives 08:20' }
    ]
  },
  [Brief.Dashboard]: {
    lede: 'Everything to bake, pack and deliver today.',
    nav: ['Orders', 'Menu', 'Reports'],
    section: 'Right now',
    items: [
      { title: '48 orders', line: '12 to bake before 6 am' },
      { title: '1,240 euro', line: 'Sales so far today' },
      { title: '7 deliveries', line: 'Next one leaves at 9:30' }
    ]
  }
};

export const GENERIC_ITEMS: Item[] = [
  { title: 'Made to measure', line: 'Built around what you do' },
  { title: 'Ready fast', line: 'A first version in minutes' },
  { title: 'Easy to change', line: 'Edit it in plain words' }
];

export const GENERIC_NAV = ['Work', 'About', 'Contact'];

const pal = (palette: Omit<Palette, 'spot'> & { spot?: string }): Palette => ({ spot: palette.accent, ...palette });

type Draft = Pick<Look, 'id' | 'name' | 'mood' | 'palette' | 'display' | 'body' | 'displayWeight' | 'displayTracking' | 'radius' | 'headline' | 'button' | 'layout'> & { kind?: LookKind; brand: string; displayCase?: TextCase; brief: Brief };

const COMPOSITION_OF: Record<LookLayout, Composition> = { [LookLayout.Clean]: Composition.First, [LookLayout.Poster]: Composition.Second, [LookLayout.Glow]: Composition.Third, [LookLayout.Board]: Composition.Third };

const made = ({ brief, kind = LookKind.Free, displayCase = TextCase.Normal, ...draft }: Draft): Look => ({ kind, displayCase, ...CONTENT[brief], ...draft, composition: COMPOSITION_OF[draft.layout], density: Density.Regular, scale: Scale.Regular, ...(brief === Brief.Dashboard ? { shape: SampleShape.Dashboard, dash: BAKERY_DASH } : { shape: SampleShape.Page, dash: null }) });

const SITE = Brief.Site;

const DASH = Brief.Dashboard;

const CLEAN_TRACK = '-0.04em';

const CLEAN_SITE = made({
  brief: SITE,
  kind: LookKind.Clean,
  id: 'nocturne-clean',
  name: 'Clean',
  mood: 'white, one sans, thin lines',
  brand: 'Nocturne',
  palette: pal({ page: '#ffffff', surface: '#ffffff', ink: '#0a0a0a', muted: '#737373', accent: '#171717', onAccent: '#fafafa', line: '#e5e5e5', spot: '#004dff' }),
  display: 'Geist',
  body: 'Geist',
  displayWeight: 600,
  displayTracking: CLEAN_TRACK,
  radius: 8,
  headline: 'Sleeper trains, simply.',
  button: 'Book a seat',
  layout: LookLayout.Clean
});

const CLEAN_DASHBOARD = made({
  brief: DASH,
  kind: LookKind.Clean,
  id: 'bakery-clean',
  name: 'Clean',
  mood: 'near black, one sans, thin lines',
  brand: 'Bakery',
  palette: pal({ page: '#0a0a0a', surface: '#0a0a0a', ink: '#fafafa', muted: '#a1a1a1', accent: '#fafafa', onAccent: '#0a0a0a', line: '#262626', spot: '#004dff' }),
  display: 'Geist',
  body: 'Geist',
  displayWeight: 600,
  displayTracking: CLEAN_TRACK,
  radius: 10,
  headline: 'Orders, today',
  button: 'New order',
  layout: LookLayout.Clean
});

const NOCTURNE_FREE: Look[] = [
  made({
    brief: SITE,
    id: 'nocturne-postcard',
    name: 'Postcard',
    mood: 'warm paper, a railway poster',
    brand: 'Nocturne',
    palette: pal({ page: '#f2e9d8', surface: '#fbf6ea', ink: '#1b2440', muted: '#6b6a78', accent: '#d6431f', onAccent: '#ffffff', line: '#d9cdb4' }),
    display: 'Fraunces',
    body: 'Inter Tight',
    displayWeight: 500,
    displayTracking: '-0.03em',
    radius: 3,
    headline: 'Go to sleep in Paris. Wake up in Vienna.',
    button: 'See the timetable',
    layout: LookLayout.Poster
  }),
  made({
    brief: SITE,
    id: 'nocturne-midnight',
    name: 'Midnight line',
    mood: 'deep blue, gold lamp light',
    brand: 'Nocturne',
    palette: pal({ page: '#0b1030', surface: '#151c47', ink: '#f6efe0', muted: '#9aa3cf', accent: '#f4b942', onAccent: '#1a1403', line: '#2a3470' }),
    display: 'Syne',
    body: 'DM Sans',
    displayWeight: 700,
    displayTracking: '-0.02em',
    radius: 18,
    headline: 'The night is the best part of the trip.',
    button: 'Book a berth',
    layout: LookLayout.Glow
  }),
  made({
    brief: SITE,
    id: 'nocturne-timetable',
    name: 'Timetable',
    mood: 'black and white, signal yellow',
    brand: 'Nocturne',
    palette: pal({ page: '#f4f4ef', surface: '#ffffff', ink: '#0d0d0d', muted: '#5d5d58', accent: '#ffd400', onAccent: '#0d0d0d', line: '#0d0d0d' }),
    display: 'Archivo Black',
    body: 'JetBrains Mono',
    displayWeight: 400,
    displayTracking: '-0.02em',
    displayCase: TextCase.Upper,
    radius: 0,
    headline: 'Nocturne. 14 night trains. 0 airports.',
    button: 'Buy a ticket',
    layout: LookLayout.Board
  }),
  made({
    brief: SITE,
    id: 'nocturne-ink',
    name: 'Ink',
    mood: 'bone on black, one red line',
    brand: 'Nocturne',
    palette: pal({ page: '#14110f', surface: '#1d1916', ink: '#efe6d4', muted: '#a29a8a', accent: '#e0482b', onAccent: '#ffffff', line: '#3a332c' }),
    display: 'Fraunces',
    body: 'DM Sans',
    displayWeight: 400,
    displayTracking: '-0.04em',
    radius: 0,
    headline: 'Cities are better after dark.',
    button: 'Choose a night',
    layout: LookLayout.Poster
  })
];

const DASHBOARD_FREE: Look[] = [
  made({
    brief: DASH,
    id: 'graphite',
    name: 'Graphite',
    mood: 'dark, quiet, numbers first',
    brand: 'Bakery',
    palette: pal({ page: '#0f1115', surface: '#181b21', ink: '#eceef2', muted: '#8a909c', accent: '#ff7a1a', onAccent: '#1a0e03', line: '#262a33' }),
    display: 'DM Sans',
    body: 'DM Sans',
    displayWeight: 600,
    displayTracking: '-0.025em',
    radius: 12,
    headline: 'Orders, today',
    button: 'New order',
    layout: LookLayout.Glow
  }),
  made({
    brief: DASH,
    id: 'flour',
    name: 'Flour',
    mood: 'warm, soft, a bakery counter',
    brand: 'Bakery',
    palette: pal({ page: '#f7efe3', surface: '#fffaf1', ink: '#3a2418', muted: '#8b6f5c', accent: '#b5532a', onAccent: '#ffffff', line: '#e8d9c2' }),
    display: 'Fraunces',
    body: 'DM Sans',
    displayWeight: 500,
    displayTracking: '-0.02em',
    radius: 22,
    headline: 'Good morning. 48 orders.',
    button: 'New order',
    layout: LookLayout.Poster
  }),
  made({
    brief: DASH,
    id: 'ledger',
    name: 'Ledger',
    mood: 'a printed report, hard lines',
    brand: 'Bakery',
    palette: pal({ page: '#f6f7f9', surface: '#ffffff', ink: '#101828', muted: '#667085', accent: '#2147ff', onAccent: '#ffffff', line: '#101828' }),
    display: 'Archivo Black',
    body: 'JetBrains Mono',
    displayWeight: 400,
    displayTracking: '-0.02em',
    displayCase: TextCase.Upper,
    radius: 0,
    headline: 'Orders. Today.',
    button: 'New order',
    layout: LookLayout.Board
  }),
  made({
    brief: DASH,
    id: 'pastry',
    name: 'Pastry',
    mood: 'cream and pistachio, round',
    brand: 'Bakery',
    palette: pal({ page: '#fbf6ea', surface: '#ffffff', ink: '#23301f', muted: '#76806f', accent: '#6f9a3d', onAccent: '#ffffff', line: '#e6dfc9' }),
    display: 'Syne',
    body: 'DM Sans',
    displayWeight: 700,
    displayTracking: '-0.02em',
    radius: 28,
    headline: 'A busy morning, in order.',
    button: 'New order',
    layout: LookLayout.Glow
  })
];

export const CLEAN: Record<Brief, Look> = { [Brief.Site]: CLEAN_SITE, [Brief.Dashboard]: CLEAN_DASHBOARD };

export const FREE: Record<Brief, Look[]> = { [Brief.Site]: NOCTURNE_FREE, [Brief.Dashboard]: DASHBOARD_FREE };

export type Stage = { role: string; doing: string };

export const STAGES: Record<Brief, Stage[]> = {
  [Brief.Site]: [
    { role: 'Colour', doing: 'Choosing colours for a night journey' },
    { role: 'Type', doing: 'Pairing two typefaces' },
    { role: 'Layout', doing: 'Drawing a headline, a button, a section' },
    { role: 'Contrast', doing: 'Checking contrast' }
  ],
  [Brief.Dashboard]: [
    { role: 'Colour', doing: 'Choosing calm colours for daily work' },
    { role: 'Type', doing: 'Pairing two typefaces' },
    { role: 'Layout', doing: 'Drawing numbers and cards' },
    { role: 'Contrast', doing: 'Checking contrast' }
  ]
};

export type Example = { label: string; request: string };

export const EXAMPLES: Example[] = [
  { label: 'Night train site', request: NOCTURNE_REQUEST },
  { label: 'Bakery dashboard', request: DASHBOARD_REQUEST },
  { label: 'Ceramics portfolio', request: 'a portfolio for my ceramics studio' },
  { label: 'Sleep app landing', request: 'a landing page for my sleep tracking app' }
];

export const PLACEHOLDERS = EXAMPLES.map((example) => example.request);
