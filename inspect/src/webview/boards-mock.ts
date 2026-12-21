export enum Component {
  Note = 'Note',
  Doc = 'Doc',
  Image = 'Image',
  Sticky = 'Sticky',
  Arrow = 'Arrow',
  PageRef = 'PageRef',
  Graphic = 'Graphic'
}

export type Author = { name: string; initial: string; ago: string };

export type Picture = { label: string; src: string };

type Placement = { id: string; x: number; y: number; w: number; h: number; line: number; author: Author | null };

export type BoardItem = Placement &
  (
    | { component: Component.Note; title: string; text: string }
    | { component: Component.Doc; title: string; body: string }
    | { component: Component.Image; pictures: Picture[] }
    | { component: Component.Sticky; text: string }
    | { component: Component.Arrow }
    | { component: Component.PageRef; route: string; src: string }
    | { component: Component.Graphic; kicker: string; headline: string; sub: string }
  );

export type Board = { id: string; title: string; width: number; height: number; items: BoardItem[] };

const CLAUDE: Author = { name: 'Claude Code', initial: 'C', ago: '2 min ago' };
const CURSOR: Author = { name: 'Cursor', initial: 'C', ago: '1 h ago' };
const CODEX: Author = { name: 'Codex', initial: 'X', ago: 'yesterday' };

const INK = '#16161a';
const SOFT = '#e9e9ee';
const ACCENT = '#ff6a1a';

const asImage = (svg: string): string => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

const tier = (index: number, name: string, price: string): string => {
  const x = 30 + index * 190;
  const hot = index === 1;

  return `<rect x="${x}" y="150" width="170" height="190" rx="12" fill="${hot ? ACCENT : SOFT}"/><text x="${x + 18}" y="188" font-size="15" font-weight="600" fill="${hot ? '#fff' : INK}">${name}</text><text x="${x + 18}" y="240" font-size="34" font-weight="700" fill="${hot ? '#fff' : INK}">${price}</text><rect x="${x + 18}" y="290" width="134" height="30" rx="8" fill="${hot ? '#fff' : INK}"/>`;
};

const pricingShot = (prices: string[]): string => {
  const names = ['Free', 'Pro', 'Team'];
  const tiers = names.map((name, i) => tier(i, name, prices[i])).join('');

  return asImage(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 380" font-family="-apple-system,system-ui,sans-serif"><rect width="600" height="380" fill="#fff"/><rect x="30" y="26" width="90" height="14" rx="7" fill="${INK}"/><text x="30" y="92" font-size="26" font-weight="700" fill="${INK}">Simple pricing</text><rect x="30" y="106" width="220" height="10" rx="5" fill="${SOFT}"/>${tiers}</svg>`);
};

const PRICING_BEFORE = pricingShot(['$0', '$29', '$99']);
const PRICING_AFTER = pricingShot(['$0', '$19', '$79']);

const PRICING_DOC = `- Three tiers read faster than four
- The **Pro** card hides the annual saving
- The call to action says "Submit"

### Proposed tiers
- Free: $0, one site
- Pro: $19, unlimited sites
- Team: $79, five seats

Change the label in \`PricingCard.svelte\`:

\`\`\`svelte
<Button>Start free trial</Button>
\`\`\``;

const COPY_DOC = `- "Start free trial" beats "Submit"
- Show the yearly price first
- Drop the comparison table below the fold`;

export const BOARDS: Board[] = [
  {
    id: 'pricing-redesign',
    title: 'Pricing redesign',
    width: 2560,
    height: 1120,
    items: [
      { id: 'findings', component: Component.Doc, x: 0, y: 0, w: 440, h: 540, line: 12, author: CLAUDE, title: 'Pricing findings', body: PRICING_DOC },
      { id: 'cta-note', component: Component.Note, x: 0, y: 600, w: 440, h: 200, line: 24, author: CURSOR, title: 'The call to action', text: 'The button says "Submit". Nobody knows what happens next.' },
      { id: 'link-arrow', component: Component.Arrow, x: 450, y: 150, w: 100, h: 40, line: 30, author: null },
      { id: 'before-after', component: Component.Image, x: 560, y: 0, w: 660, h: 340, line: 33, author: CLAUDE, pictures: [{ label: 'Before', src: PRICING_BEFORE }, { label: 'After', src: PRICING_AFTER }] },
      { id: 'live-pricing', component: Component.PageRef, x: 560, y: 420, w: 320, h: 260, line: 41, author: CURSOR, route: '/pricing', src: PRICING_AFTER },
      { id: 'sticky', component: Component.Sticky, x: 940, y: 420, w: 280, h: 180, line: 47, author: CODEX, text: 'Ask Anna if annual billing stays.' },
      { id: 'copy', component: Component.Doc, x: 1300, y: 0, w: 400, h: 340, line: 52, author: CODEX, title: 'Copy to test', body: COPY_DOC },
      { id: 'promo', component: Component.Graphic, x: 1300, y: 420, w: 1200, h: 630, line: 60, author: CLAUDE, kicker: 'Pricing', headline: 'Pro is now $19', sub: 'Unlimited sites. Start free, upgrade when it grows.' }
    ]
  },
  {
    id: 'checkout-audit',
    title: 'Checkout audit',
    width: 1500,
    height: 700,
    items: [
      { id: 'audit', component: Component.Doc, x: 0, y: 0, w: 440, h: 420, line: 10, author: CLAUDE, title: 'Audit notes', body: '### Checkout audit\n- The card field loses focus on blur\n- The error text is red on red\n- Back button drops the cart\n\nFix order: `CardField.svelte` first.' },
      { id: 'sticky', component: Component.Sticky, x: 520, y: 0, w: 280, h: 180, line: 20, author: CURSOR, text: 'Retest on Safari.' }
    ]
  }
];

export const boardOf = (boards: Board[], id: string | null): Board | null => boards.find((one) => one.id === id) ?? null;

export const noteCount = (board: Board): number => board.items.filter((item) => item.component === Component.Doc || item.component === Component.Note).length;

export const boardFile = (board: Board): string => `.feega/boards/${board.id}/Board.tsx`;
