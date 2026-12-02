import type { LayerGlyph } from '../../editor-mock/glyphs';

export enum LeftTab {
  Layers = 'layers',
  Pages = 'pages',
  Components = 'components'
}

export enum RightTab {
  Properties = 'properties',
  Changes = 'changes',
  Ai = 'ai'
}

export enum Pane {
  Left = 'left',
  Preview = 'preview',
  Right = 'right'
}

export enum Sheet {
  Open = 'open',
  Closed = 'closed'
}

export enum PageId {
  Home = 'home',
  Pricing = 'pricing',
  Post = 'post'
}

export enum Comp {
  Button = 'Button',
  Card = 'Card',
  Badge = 'Badge'
}

export enum Control {
  Text = 'text',
  Select = 'select',
  Toggle = 'toggle'
}

export enum Device {
  Full = 'full',
  Desktop = 'desktop',
  Tablet = 'tablet',
  Phone = 'phone'
}

export enum Role {
  User = 'user',
  Agent = 'agent'
}

export type PropValue = string | boolean;
export type Props = Record<string, PropValue>;
export type PropDef = { name: string; control: Control; options?: string[] };

export type Design = { w: string; h: string; padding: string; margin: string; font: string; size: string; weight: string; colour: string; radius: string; opacity: string };

export type El = {
  id: string;
  page: PageId;
  parent: string | null;
  depth: number;
  name: string;
  glyph: LayerGlyph;
  file: string;
  line: number;
  classes: string;
  comp?: Comp;
  props?: Props;
  design: Design;
};

export type Page = { id: PageId; route: string; shown: string; file: string; folder?: string; label: string };
export type Change = { id: string; prop: string; value: string; at: string; time: string; diff: string[]; el?: string; name?: string };
export type Message = { role: Role; text: string };

export const COMPONENTS: Record<Comp, { file: string; props: PropDef[] }> = {
  [Comp.Button]: {
    file: 'src/lib/Button.svelte',
    props: [
      { name: 'label', control: Control.Text },
      { name: 'variant', control: Control.Select, options: ['primary', 'ghost'] },
      { name: 'size', control: Control.Select, options: ['sm', 'md'] }
    ]
  },
  [Comp.Card]: {
    file: 'src/lib/Card.svelte',
    props: [
      { name: 'title', control: Control.Text },
      { name: 'price', control: Control.Text },
      { name: 'featured', control: Control.Toggle }
    ]
  },
  [Comp.Badge]: {
    file: 'src/lib/Badge.svelte',
    props: [
      { name: 'text', control: Control.Text },
      { name: 'tone', control: Control.Select, options: ['accent', 'neutral'] }
    ]
  }
};

export const PAGES: Page[] = [
  { id: PageId.Home, route: '/', shown: '/', file: 'src/routes/+page.svelte', label: '/' },
  { id: PageId.Pricing, route: '/pricing', shown: '/pricing', file: 'src/routes/pricing/+page.svelte', label: 'pricing' },
  { id: PageId.Post, route: '/blog/[slug]', shown: '/blog/ship-faster', file: 'src/routes/blog/[slug]/+page.svelte', folder: 'blog', label: '[slug]' }
];

export const DEVICE_WIDTH: Record<Device, number | null> = {
  [Device.Full]: null,
  [Device.Desktop]: 1100,
  [Device.Tablet]: 768,
  [Device.Phone]: 390
};

const BASE: Design = { w: 'auto', h: 'auto', padding: '0', margin: '0', font: 'Inter', size: '16', weight: 'Regular', colour: '#f0eee9', radius: '0', opacity: '100' };

type Extra = { classes?: string; comp?: Comp; props?: Props; design?: Partial<Design> };
type Row = [depth: number, id: string, name: string, glyph: LayerGlyph, line: number, extra?: Extra];

function tree(page: PageId, file: string, rows: Row[]): El[] {
  const stack: string[] = [];
  return rows.map(([depth, id, name, glyph, line, extra]) => {
    stack.length = depth;
    const parent = stack[depth - 1] ?? null;
    stack[depth] = id;
    const classes = extra?.classes ?? name.split('.').slice(1).join(' ');
    return { id, page, parent, depth, name, glyph, file, line, classes, comp: extra?.comp, props: extra?.props, design: { ...BASE, ...extra?.design } };
  });
}

function nav(p: string, cta: string): Row[] {
  return [
    [1, `${p}.nav`, 'header.bar', 'header', 4, { design: { padding: '16 32', h: '64' } }],
    [2, `${p}.brand`, 'a.brand', 'flexRow', 5, { design: { size: '18', weight: 'Semibold' } }],
    [2, `${p}.links`, 'nav', 'nav', 6, { classes: 'links', design: { size: '14', colour: '#b4b1ab' } }],
    [2, `${p}.cta`, 'Button', 'button', 9, { comp: Comp.Button, classes: '', props: { label: cta, variant: 'ghost', size: 'sm' }, design: { size: '14', radius: '8' } }]
  ];
}

export const ELEMENTS: El[] = [
  ...tree(PageId.Home, 'src/routes/+page.svelte', [
    [0, 'home.root', 'body', 'flexColumn', 1, { design: { w: '100%', h: '100%' } }],
    ...nav('home', 'Sign in'),
    [1, 'home.hero', 'section.hero', 'flexColumn', 14, { design: { padding: '72 32', w: '100%' } }],
    [2, 'home.badge', 'Badge', 'text', 15, { comp: Comp.Badge, classes: '', props: { text: 'new · v2 is live', tone: 'accent' }, design: { size: '12', radius: '999', padding: '4 10' } }],
    [2, 'home.title', 'h1.title', 'h1', 16, { design: { size: '56', weight: 'Semibold', w: '640', h: '120' } }],
    [2, 'home.lead', 'p.lead', 'text', 17, { design: { size: '18', colour: '#b4b1ab', w: '520', h: '56' } }],
    [2, 'home.actions', 'div.actions', 'flexRow', 18, { design: { margin: '24 0 0' } }],
    [3, 'home.primary', 'Button', 'button', 19, { comp: Comp.Button, classes: '', props: { label: 'Start free', variant: 'primary', size: 'md' }, design: { radius: '10', padding: '12 20' } }],
    [3, 'home.ghost', 'Button', 'button', 20, { comp: Comp.Button, classes: '', props: { label: 'See pricing', variant: 'ghost', size: 'md' }, design: { radius: '10', padding: '12 20' } }],
    [1, 'home.features', 'section.features', 'grid', 24, { design: { padding: '0 32 64', w: '100%' } }],
    [2, 'home.f1', 'article.card', 'repeat', 25, { classes: 'card', design: { padding: '20', radius: '14', h: '120' } }],
    [2, 'home.f2', 'article.card', 'repeat', 26, { classes: 'card', design: { padding: '20', radius: '14', h: '120' } }],
    [2, 'home.f3', 'article.card', 'repeat', 27, { classes: 'card', design: { padding: '20', radius: '14', h: '120' } }],
    [1, 'home.slider', 'section.slider', 'flexColumn', 30, { design: { padding: '0 32 48', w: '100%', h: '140' } }]
  ]),
  ...tree(PageId.Pricing, 'src/routes/pricing/+page.svelte', [
    [0, 'pricing.root', 'body', 'flexColumn', 1, { design: { w: '100%', h: '100%' } }],
    ...nav('pricing', 'Sign in'),
    [1, 'pricing.head', 'section.head', 'flexColumn', 12, { design: { padding: '56 32 24' } }],
    [2, 'pricing.title', 'h1.title', 'h1', 13, { design: { size: '48', weight: 'Semibold', w: '560', h: '56' } }],
    [2, 'pricing.lead', 'p.lead', 'text', 14, { design: { size: '17', colour: '#b4b1ab', w: '480', h: '28' } }],
    [1, 'pricing.plans', 'section.plans', 'grid', 17, { design: { padding: '16 32 64', w: '100%' } }],
    [2, 'pricing.free', 'Card', 'repeat', 18, { comp: Comp.Card, classes: '', props: { title: 'Free', price: '€0', featured: false }, design: { padding: '24', radius: '16' } }],
    [2, 'pricing.pro', 'Card', 'repeat', 19, { comp: Comp.Card, classes: '', props: { title: 'Pro', price: '€12', featured: true }, design: { padding: '24', radius: '16' } }],
    [2, 'pricing.team', 'Card', 'repeat', 20, { comp: Comp.Card, classes: '', props: { title: 'Team', price: '€29', featured: false }, design: { padding: '24', radius: '16' } }]
  ]),
  ...tree(PageId.Post, 'src/routes/blog/[slug]/+page.svelte', [
    [0, 'post.root', 'body', 'flexColumn', 1, { design: { w: '100%', h: '100%' } }],
    ...nav('post', 'Subscribe'),
    [1, 'post.article', 'article.post', 'flexColumn', 12, { classes: 'post', design: { padding: '48 32', w: '680' } }],
    [2, 'post.tag', 'Badge', 'text', 13, { comp: Comp.Badge, classes: '', props: { text: 'engineering', tone: 'neutral' }, design: { size: '12', radius: '999', padding: '4 10' } }],
    [2, 'post.title', 'h1.title', 'h1', 14, { design: { size: '44', weight: 'Semibold', w: '620', h: '104' } }],
    [2, 'post.meta', 'p.meta', 'text', 15, { design: { size: '14', colour: '#8a8780', h: '20' } }],
    [2, 'post.body', 'p.body', 'text', 16, { design: { size: '17', colour: '#b4b1ab', h: '96' } }],
    [2, 'post.quote', 'blockquote', 'text', 17, { classes: 'quote', design: { size: '20', padding: '0 0 0 16', h: '64' } }]
  ])
];

export const SEED_CHANGES: Change[] = [
  { id: 'seed-1', prop: 'font-size', value: '56px', at: 'src/routes/+page.svelte:16', time: '2 min ago', diff: ['- <h1 class="title text-5xl">', '+ <h1 class="title text-[56px]">'] },
  { id: 'seed-2', prop: 'padding', value: '72px 32px', at: 'src/routes/+page.svelte:14', time: '6 min ago', diff: ['- <section class="hero py-16 px-8">', '+ <section class="hero py-[72px] px-8">'] },
  { id: 'seed-3', prop: 'price', value: '€12', at: 'src/routes/pricing/+page.svelte:19', time: '11 min ago', diff: ['- <Card title="Pro" price="€9" featured />', '+ <Card title="Pro" price="€12" featured />'] }
];

export const AGENT_CHANGE: Change = { id: 'agent-1', prop: 'gap', value: '24px', at: 'src/routes/+page.svelte:24', time: 'just now', diff: ['- <section class="features gap-4">', '+ <section class="features gap-6">'] };

export const CHAT: Message[] = [
  { role: Role.User, text: 'make the hero calmer. less padding below the buttons' },
  { role: Role.Agent, text: 'done. trimmed the hero spacing in +page.svelte and kept the buttons aligned. 1 change, see the changes tab.' },
  { role: Role.User, text: 'now the pro plan should say €12' },
  { role: Role.Agent, text: 'updated the price prop on the Pro card in pricing/+page.svelte.' }
];

export const AGENT_REPLY = 'on it. wrote the edit to src/routes/+page.svelte. check the changes tab.';

export enum Act {
  Click = 'click',
  Type = 'type',
  Choose = 'choose'
}

export type DemoStep = { target: string; act: Act; value?: string; holdMs: number };

const el = (id: string) => `[data-el="${id}"]`;
const demo = (id: string) => `[data-demo="${id}"]`;

export const DEMO_STEPS: DemoStep[] = [
  { target: el('home.title'), act: Act.Click, holdMs: 1600 },
  { target: demo('colour-orange'), act: Act.Click, holdMs: 2200 },
  { target: demo('page-pricing'), act: Act.Click, holdMs: 2000 },
  { target: demo('page-post'), act: Act.Click, holdMs: 2000 },
  { target: demo('page-home'), act: Act.Click, holdMs: 1600 },
  { target: demo('slide-1'), act: Act.Click, holdMs: 1800 },
  { target: demo('slide-2'), act: Act.Click, holdMs: 1800 },
  { target: demo('left-components'), act: Act.Click, holdMs: 1600 },
  { target: demo('comp-Button'), act: Act.Click, holdMs: 1800 },
  { target: demo('prop-label'), act: Act.Type, value: 'Get started', holdMs: 2000 },
  { target: demo('prop-variant'), act: Act.Choose, value: 'primary', holdMs: 2200 },
  { target: demo('focus-back'), act: Act.Click, holdMs: 1600 },
  { target: demo('right-changes'), act: Act.Click, holdMs: 2500 },
  { target: demo('revert-all'), act: Act.Click, holdMs: 1600 }
];

export const DEMO_RESET: string[] = ['focus-back', 'slide-0', 'left-pages', 'page-home', 'right-properties', 'colour-default'];

export const COLOURS = [
  { id: 'default', hex: '#f0eee9' },
  { id: 'orange', hex: '#ff5100' },
  { id: 'blue', hex: '#0a84ff' },
  { id: 'green', hex: '#30d158' }
];

export const QUOTES = [
  { text: 'Finally a design tool that edits my real code.', who: 'Maya, frontend' },
  { text: 'The diff was the review. No handoff meeting.', who: 'Jon, product' },
  { text: 'We shipped the redesign in an afternoon.', who: 'Sara, founder' }
];
