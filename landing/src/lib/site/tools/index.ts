import { SITE_URL } from '../links';
import { GROUP_ORDER, scoreOf, toFindings } from './slop/score';
import { Group, RULES, type Rule } from './slop/rules';

export const TOOLS_PATH = '/tools';
export const SLOP_PATH = `${TOOLS_PATH}/ai-slop-checker`;
export const USER_TEST_PATH = `${TOOLS_PATH}/ai-user-test`;
export const DESIGN_SCORE_PATH = `${TOOLS_PATH}/design-score`;
export const SLOP_REPORT_PATH = `${SLOP_PATH}/report`;
export const SLOP_OG_PATH = `${SLOP_PATH}/og`;

export const TOOLS_META = {
  title: 'Free tools for your site | Feega',
  description: 'Small free checkers from Feega. Paste a URL, get an answer, no sign-up. Start with the AI slop checker, the AI user test or the design score.'
} as const;

export const SLOP_META = {
  title: 'AI slop checker: is your UI AI-generated? | Feega',
  description: 'Paste a URL and get a 0 to 100 AI slop score. Free checker for the copy, colour, type and layout tells that make a page look AI-made. No sign-up.'
} as const;

export const TOOLS_HERO = {
  heading: 'free tools',
  lead: 'Small checkers for your own site. Paste a URL, get an answer. No sign-up, nothing stored.'
} as const;

export type Tool = { readonly path: string; readonly name: string; readonly blurb: string; readonly cta: string };

export const TOOLS: readonly Tool[] = [
  {
    path: SLOP_PATH,
    name: 'ai slop checker',
    blurb: 'Scores how AI-made a page looks, from 0 to 100. Every tell comes with the reason and the fix.',
    cta: 'check a page'
  },
  {
    path: USER_TEST_PATH,
    name: 'ai user test',
    blurb: 'AI visitors use your site like real customers. See where they get stuck and what to fix first.',
    cta: 'run the test'
  },
  {
    path: DESIGN_SCORE_PATH,
    name: 'design score',
    blurb: 'Grades how well a page is designed, from 0 to 100, with a score per category and the fixes that matter.',
    cta: 'score a page'
  }
];

export const SLOP_HERO = {
  eyebrow: 'free tool',
  heading: 'ai slop checker',
  lead: 'paste a url. feega reads the copy, the css and the layout, then scores how ai-made the page looks, from 0 to 100.',
  label: 'page address',
  placeholder: 'yoursite.com',
  button: 'check my page',
  busy: 'checking',
  fine: 'free, no sign-up. the page is read once and nothing is stored.'
} as const;

export const SLOP_GROUP_INTRO: Readonly<Record<Group, string>> = {
  [Group.Copy]: 'What the words give away: punctuation, stock vocabulary and sentence shapes.',
  [Group.Visual]: 'What the page looks like: gradients, centring, cards and logo rows.',
  [Group.System]: 'What sits under the page: colours, type sizes, radii and fonts.'
};

export const SLOP_RULE_COUNT = RULES.length;

export const RULES_BY_GROUP: readonly { readonly group: Group; readonly rules: readonly Rule[] }[] = GROUP_ORDER.map((group) => ({ group, rules: RULES.filter((r) => r.group === group) }));

export const SLOP_CTA = {
  text: 'The checker finds the tells. Feega fixes them where they live: click the element in your running app and the change lands in your code.',
  label: 'fix these right in your code with Feega',
  href: '/download'
} as const;

export const SLOP_FAQ = [
  {
    q: 'What is AI slop in a UI?',
    a: 'Defaults that appear when nobody made a choice: a purple gradient, a centred hero, three icon cards, stock words, em dashes. None of them is wrong on its own. Together they say that nobody decided.'
  },
  {
    q: 'How is the score calculated?',
    a: `Each of the ${SLOP_RULE_COUNT} rules has a weight set by how loud the tell is. Every rule that fires adds its weight, capped at 100. Under 25 reads human. Over 75 is peak slop.`
  },
  {
    q: 'Does it use an AI model?',
    a: 'No. It is a fixed set of rules over the HTML and CSS of the page. The same page gets the same score every time.'
  },
  {
    q: 'Does it run the JavaScript on my page?',
    a: 'No. It reads the HTML and stylesheets your server sends. A page that builds its content in the browser shows little text, and the report says so.'
  },
  {
    q: 'Can a page made by hand score high?',
    a: 'Yes. The checker finds common defaults, not who made the page. A hand-built page can still use Inter, a centred hero and three feature cards. Treat the score as a prompt to choose on purpose.'
  },
  {
    q: 'Is my page stored?',
    a: 'No. Nothing is saved. The share link holds only the address, and opening it runs the check again.'
  },
  {
    q: 'Which pages can it check?',
    a: 'Public pages on http and https. Private networks, localhost and anything behind a login are refused.'
  }
] as const;

export type FamilyId = 'copy' | 'gradient' | 'columns' | 'centred' | 'nested' | 'sprawl';

export type Family = { readonly id: FamilyId; readonly title: string; readonly text: string; readonly alt: string; readonly rules: readonly string[] };

export const SLOP_FAMILIES: readonly Family[] = [
  { id: 'copy', title: 'stock words and dashes', text: 'The same dozen buzzwords and a long dash in every sentence.', alt: 'A sentence with stock words and an em dash highlighted.', rules: ['em-dash', 'stock-words', 'not-x-but-y', 'throat-clearing'] },
  { id: 'gradient', title: 'the purple gradient', text: 'Indigo to violet on the hero, the default brand colour of generated sites.', alt: 'A small hero with a purple to indigo gradient.', rules: ['purple-gradient', 'indigo-primary', 'gradient-text'] },
  { id: 'columns', title: 'three icon columns', text: 'An icon, a two-word title and one line, three times in a row.', alt: 'A wireframe of three equal columns, each with an icon and two lines.', rules: ['icon-feature-grid', 'emoji-bullets', 'emoji-in-copy'] },
  { id: 'centred', title: 'everything centred', text: 'One axis for the whole page, topped by a pill badge.', alt: 'A hero wireframe with a pill badge, headline and two buttons, all centred.', rules: ['centred-everything', 'pill-badge-hero', 'generic-ctas'] },
  { id: 'nested', title: 'cards inside cards', text: 'Boxes in boxes, with frosted glass and glow on every surface.', alt: 'Three nested rounded cards with shadows.', rules: ['nested-cards', 'glassmorphism', 'glow-blobs'] },
  { id: 'sprawl', title: 'design system sprawl', text: 'Fourteen nearly identical colours and a size for every mood.', alt: 'A strip of fourteen slightly different colour dots and seven type sizes.', rules: ['too-many-colors', 'too-many-sizes', 'too-many-radii', 'overused-font', 'hardcoded-colors'] }
];

export const SLOP_ALL_RULES = `all ${SLOP_RULE_COUNT} rules`;

export const SLOP_NOTE = `${SLOP_RULE_COUNT} fixed rules. No AI model, no sign-up, nothing stored.`;

export const SLOP_SAMPLE_HITS = [
  { id: 'purple-gradient', snippets: ['linear-gradient(135deg, #6366f1, #8b5cf6)'] },
  { id: 'overused-font', snippets: ['only inter'] },
  { id: 'icon-feature-grid', snippets: ['3 icon, title and blurb columns'] }
] as const;

export const SLOP_SAMPLE_SCORE = scoreOf(SLOP_SAMPLE_HITS);

export const SLOP_SAMPLE = toFindings(SLOP_SAMPLE_HITS);

export const reportPath = (url: string): string => `${SLOP_REPORT_PATH}?url=${encodeURIComponent(url)}`;

export const ogImageUrl = (score: number): string => `${SITE_URL}${SLOP_OG_PATH}?score=${score}`;

export const ogImageAlt = (score: number): string => `Feega AI slop checker result: a score of ${score} out of 100.`;

const SITE = `${SITE_URL}/`;

export const SLOP_APP_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'AI slop checker',
  url: `${SITE_URL}${SLOP_PATH}`,
  description: SLOP_META.description,
  applicationCategory: 'DesignApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires a modern web browser',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
  publisher: { '@type': 'Organization', name: 'Feega', url: SITE }
} as const;
