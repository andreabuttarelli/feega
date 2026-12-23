import { LookLayout, TextCase, type Look } from './model';

export enum Brief {
  Site = 'site',
  Dashboard = 'dashboard'
}

export const NOCTURNE_REQUEST = 'a site for my night train company, Nocturne';

export const DASHBOARD_REQUEST = 'a dashboard to follow the orders of my bakery';

const DASHBOARD_WORDS = /dashboard|admin|analytics|tracker|crm/i;

export const briefOf = (request: string) => (DASHBOARD_WORDS.test(request) ? Brief.Dashboard : Brief.Site);

const NOCTURNE: Look[] = [
  {
    id: 'nocturne-postcard',
    name: 'Postcard',
    mood: 'warm paper, a railway poster',
    brand: 'Nocturne',
    palette: { page: '#f2e9d8', surface: '#fbf6ea', ink: '#1b2440', muted: '#6b6a78', accent: '#d6431f', onAccent: '#ffffff', line: '#d9cdb4' },
    display: 'Fraunces',
    body: 'Inter Tight',
    displayWeight: 500,
    displayTracking: '-0.03em',
    displayCase: TextCase.Normal,
    radius: 3,
    headline: 'Go to sleep in Paris. Wake up in Vienna.',
    button: 'See the timetable',
    cardTitle: 'Paris to Vienna',
    cardLine: 'Departs 21:40. Arrives 09:12.',
    layout: LookLayout.Poster
  },
  {
    id: 'nocturne-midnight',
    name: 'Midnight line',
    mood: 'deep blue, gold lamp light',
    brand: 'Nocturne',
    palette: { page: '#0b1030', surface: '#151c47', ink: '#f6efe0', muted: '#9aa3cf', accent: '#f4b942', onAccent: '#1a1403', line: '#2a3470' },
    display: 'Syne',
    body: 'DM Sans',
    displayWeight: 700,
    displayTracking: '-0.02em',
    displayCase: TextCase.Normal,
    radius: 18,
    headline: 'The night is the best part of the trip.',
    button: 'Book a berth',
    cardTitle: 'Sleeper cabin',
    cardLine: 'Bed, breakfast, a window.',
    layout: LookLayout.Glow
  },
  {
    id: 'nocturne-timetable',
    name: 'Timetable',
    mood: 'black and white, signal yellow',
    brand: 'Nocturne',
    palette: { page: '#f4f4ef', surface: '#ffffff', ink: '#0d0d0d', muted: '#5d5d58', accent: '#ffd400', onAccent: '#0d0d0d', line: '#0d0d0d' },
    display: 'Archivo Black',
    body: 'JetBrains Mono',
    displayWeight: 400,
    displayTracking: '-0.02em',
    displayCase: TextCase.Upper,
    radius: 0,
    headline: 'Nocturne. 14 night trains. 0 airports.',
    button: 'Buy a ticket',
    cardTitle: 'N 311 / 21:40',
    cardLine: 'Paris Est to Wien Hbf',
    layout: LookLayout.Board
  }
];

const DASHBOARD: Look[] = [
  {
    id: 'ledger',
    name: 'Ledger',
    mood: 'clear, a printed report',
    brand: 'Bakery',
    palette: { page: '#f6f7f9', surface: '#ffffff', ink: '#101828', muted: '#667085', accent: '#2147ff', onAccent: '#ffffff', line: '#e2e5ec' },
    display: 'Inter Tight',
    body: 'Inter Tight',
    displayWeight: 600,
    displayTracking: '-0.03em',
    displayCase: TextCase.Normal,
    radius: 8,
    headline: 'Orders, today',
    button: 'New order',
    cardTitle: '48 orders',
    cardLine: '12 to bake before 6 am',
    layout: LookLayout.Board
  },
  {
    id: 'graphite',
    name: 'Graphite',
    mood: 'dark, quiet, numbers first',
    brand: 'Bakery',
    palette: { page: '#0f1115', surface: '#181b21', ink: '#eceef2', muted: '#8a909c', accent: '#ff7a1a', onAccent: '#1a0e03', line: '#262a33' },
    display: 'DM Sans',
    body: 'DM Sans',
    displayWeight: 600,
    displayTracking: '-0.025em',
    displayCase: TextCase.Normal,
    radius: 12,
    headline: 'Orders, today',
    button: 'New order',
    cardTitle: '48 orders',
    cardLine: '12 to bake before 6 am',
    layout: LookLayout.Glow
  },
  {
    id: 'flour',
    name: 'Flour',
    mood: 'warm, soft, a bakery counter',
    brand: 'Bakery',
    palette: { page: '#f7efe3', surface: '#fffaf1', ink: '#3a2418', muted: '#8b6f5c', accent: '#b5532a', onAccent: '#ffffff', line: '#e8d9c2' },
    display: 'Fraunces',
    body: 'DM Sans',
    displayWeight: 500,
    displayTracking: '-0.02em',
    displayCase: TextCase.Normal,
    radius: 22,
    headline: 'Good morning. 48 orders.',
    button: 'New order',
    cardTitle: 'Before 6 am',
    cardLine: '12 loaves, 30 croissants',
    layout: LookLayout.Poster
  }
];

export const LOOKS: Record<Brief, Look[]> = { [Brief.Site]: NOCTURNE, [Brief.Dashboard]: DASHBOARD };

export const STAGES: Record<Brief, string[]> = {
  [Brief.Site]: ['Choosing colours for a night journey', 'Pairing two typefaces', 'Drawing a headline and a button', 'Checking contrast'],
  [Brief.Dashboard]: ['Choosing calm colours for daily work', 'Pairing two typefaces', 'Drawing a card with a number', 'Checking contrast']
};

export type Example = { label: string; request: string };

export const EXAMPLES: Example[] = [
  { label: 'Night train site', request: NOCTURNE_REQUEST },
  { label: 'Bakery dashboard', request: DASHBOARD_REQUEST },
  { label: 'Ceramics portfolio', request: 'a portfolio for my ceramics studio' },
  { label: 'Sleep app landing', request: 'a landing page for my sleep tracking app' }
];

export const PLACEHOLDERS = EXAMPLES.map((example) => example.request);
