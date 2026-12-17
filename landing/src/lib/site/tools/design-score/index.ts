import { SITE_URL } from '../../links';
import { DESIGN_SCORE_PATH } from '../index';

export { DESIGN_SCORE_PATH };

export const DESIGN_SCORE_REPORT_PATH = `${DESIGN_SCORE_PATH}/report`;

export const PROVIDER_URL_LIMIT = 8000;

export const DESIGN_SCORE_META = {
  title: 'Design score: how well designed is your site? | Feega',
  description: 'Paste a URL for an instant AI slop check, then get a full 0 to 100 design review from your own AI assistant, with scores per category and fixes.'
} as const;

export const DESIGN_SCORE_COMMAND = 'npx feega score';

export const DESIGN_SCORE_HERO = {
  heading: 'how well is your site designed?',
  lead: 'Paste a page. Feega scores it from its code in a second, and your own AI gives the full review with a score out of 100 and the fixes.',
  label: 'page address',
  placeholder: 'yoursite.com',
  button: 'score my page',
  fine: 'Free, no sign-up. The page is read once and nothing is stored.'
} as const;

export const CATEGORIES_HEADING = 'what it grades';

export const INSTANT_LABEL = 'instant score, read from the HTML and CSS';

export const INSTANT_HINT = 'Higher is better. It counts the AI tells in the code of the page. The full design score is measured in a browser.';

export const REVIEW_HEADING = 'get the full review from your AI';

export const REVIEW_LEAD = 'Pick an assistant. It opens with the page address and the grading rubric filled in, and answers with a score out of 100, a score per category and the fixes.';

export const MEASURE_HEADING = 'measure it for real';

export const MEASURE_LEAD = 'The same score, measured in a browser at desktop and phone size, with two screenshots. It is also in the Checks menu of the Feega editor.';

export type Category = { readonly name: string; readonly weight: number; readonly rule: string; readonly short: string };

export const CATEGORIES: readonly Category[] = [
  { name: 'AI slop', weight: 30, short: 'purple gradients, pill badges, stamped cards', rule: 'purple gradients, centred hero with pill badge, icon-in-tinted-square cards, three identical feature columns, stock words and em dashes, one stamped card style, glass and glow everywhere. Every tell lowers the score hard.' },
  { name: 'Craft', weight: 25, short: 'type on purpose, tight leading, one corner radius', rule: 'a distinctive typeface, or a common one set on purpose: display text at line-height 0.7 to 1.15 with negative tracking. Centred max-width container, clear type hierarchy, one dominant corner radius, images sharp and in proportion.' },
  { name: 'Clutter and defaults', weight: 25, short: 'legacy markup, loud colour, walls of text', rule: 'no legacy markup, tiled backgrounds, default serif or default-blue links, loud colours, walls of text, 8 or more buttons or 200 words in the first view, overlays covering over 25 percent of the screen.' },
  { name: 'Typography', weight: 9, short: 'few families, a short scale, readable body', rule: 'at most 2 families and 3 weights, a short type scale, no near-duplicate sizes, body 16 to 18px, line length 45 to 75 characters, headings tighter than body, uppercase text tracked wide, no text under 12px.' },
  { name: 'Colour', weight: 7, short: 'one accent, a neutral ramp, real contrast', rule: 'one accent hue plus a neutral ramp of 4 or more steps, text contrast 4.5:1 (3:1 for large text), no pure black on pure white, dark mode support.' },
  { name: 'Spacing', weight: 8, short: 'a 4 or 8px scale, shared edges', rule: 'spacing on a 4px or 8px scale, text on a few shared left edges, more space above a heading than below, equal rhythm between sections, gutters of 16px or more, container 960 to 1440px, no horizontal overflow.' },
  { name: 'Hierarchy', weight: 8, short: 'one h1, one primary action', rule: 'one h1, no skipped levels, h1 the largest text and at least 32px, one primary action in the first view, secondary actions visibly weaker.' },
  { name: 'Consistency', weight: 5, short: 'same buttons, radii and shadows', rule: 'few button styles, control heights, corner radii, icon sizes, shadows and border widths.' },
  { name: 'Accessibility', weight: 8, short: 'alt text, targets, focus, labels', rule: 'alt text, 24px minimum targets (40px for primary controls), visible focus, labelled fields, a main landmark, descriptive link text, reduced-motion fallback, pinch zoom allowed.' },
  { name: 'Layout and footer', weight: 8, short: 'varied sections, a real footer', rule: 'no three identical sections in a row, sections that change tone, width or media, a hero with headline, subline and at most two actions showing real product media. Footer organised in labelled link columns with legal links, contact details and a current copyright year.' },
  { name: 'Section mix', weight: 8, short: 'hero, proof, product, closing action', rule: 'a hero, proof (logos, testimonials or numbers), features or product, and a closing action, in landing-page order. Not the template stack of icon grid, icon grid, testimonials, generic call to action. No placeholder or duplicated sections.' },
  { name: 'Copy and clarity', weight: 8, short: 'a short headline that says what it does', rule: 'headline of 10 words or fewer that says what the product does, a specific subline, concrete verbs on buttons, plain sentences, little jargon, one headline case style, numbers or named proof early, no shouting.' }
];

export const designScorePrompt = (url: string): string =>
  [
    `Review the design of ${url} and give it a design score out of 100. Open the page on desktop (1440px wide) and on a phone (390px wide) and judge what you see, not only the text.`,
    '',
    'Score each category from 0 to 100. The weight is in brackets.',
    ...CATEGORIES.map((category) => `- ${category.name} (${category.weight}): ${category.rule}`),
    '',
    'Overall = the weighted average of the categories, then pulled down by AI slop and by the design floor: a generic AI template cannot pass about 55 and a neglected page cannot pass about 30. Tell deliberate design apart from neglect. A brutalist or unusual page made on purpose, with a distinctive typeface, a system and a clear grid, must not be punished.',
    '',
    'Calibration: a neglected 90s page scores 10 to 25, a generic AI landing page 45 to 55, a polished product site such as Linear, Apple or Stripe 85 or more.',
    '',
    'Answer with:',
    '1. The overall score as N/100 and a letter.',
    '2. A score per category with one line of reasons and the measured value where you can (sizes, ratios, counts).',
    '3. The 5 fixes that raise the score most, each with the concrete change (the value to use, the element to edit).',
    '4. What is already good and should stay.'
  ].join('\n');

export const DESIGN_SCORE_FAQ = [
  {
    q: 'What is the design score?',
    a: 'A 0 to 100 grade of how well a page is designed: type, colour, spacing, hierarchy, layout, copy and how much it looks AI-made. The same rubric is used by the Feega command line and editor.'
  },
  {
    q: 'What does Feega check, and what does my AI check?',
    a: 'Feega reads the HTML and CSS of the page and gives the AI slop score at once, with every tell and its fix. Your own assistant then looks at the page as a visitor would and grades the other categories with the rubric in the prompt.'
  },
  {
    q: 'Does Feega use an AI model?',
    a: 'No. The instant check is a fixed set of rules, so the same page gets the same score. The full review runs in the assistant you pick, under your own plan.'
  },
  {
    q: 'Can I measure the real numbers instead?',
    a: 'Yes. Run npx feega score and the address in a terminal. It opens the page in a browser at desktop and phone size, measures every rule from the rendered page and saves two screenshots.'
  },
  {
    q: 'Which pages can it check?',
    a: 'Public pages on http and https. Private networks, localhost and anything behind a login are refused.'
  },
  {
    q: 'Is my page stored?',
    a: 'No. Nothing is saved. The share link holds only the address.'
  }
] as const;

export const DESIGN_SCORE_APP_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Design score',
  url: `${SITE_URL}${DESIGN_SCORE_PATH}`,
  description: DESIGN_SCORE_META.description,
  applicationCategory: 'DesignApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires a modern web browser',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
  publisher: { '@type': 'Organization', name: 'Feega', url: `${SITE_URL}/` }
} as const;

export const weightShares = (): readonly { name: string; share: number }[] => {
  const total = CATEGORIES.reduce((sum, category) => sum + category.weight, 0);

  return CATEGORIES.map((category) => ({ name: category.name, share: category.weight / total }));
};
