import * as copy from './detect-copy';
import * as system from './detect-system';
import * as visual from './detect-visual';
import type { Page } from './page';

export enum Group {
  Copy = 'copy',
  Visual = 'visual',
  System = 'design system'
}

export enum Severity {
  Minor = 1,
  Major = 2,
  Blocker = 3
}

export type Rule = {
  readonly id: string;
  readonly catalog: string;
  readonly group: Group;
  readonly severity: Severity;
  readonly weight: number;
  readonly title: string;
  readonly why: string;
  readonly fix: string;
  readonly sources: readonly string[];
  readonly detect: (page: Page) => readonly string[];
};

export const RULES: readonly Rule[] = [
  {
    id: 'em-dash',
    catalog: 'CP20 P08',
    group: Group.Copy,
    severity: Severity.Major,
    weight: 6,
    title: 'em dashes in the copy',
    why: 'Language models reach for the em dash in almost every sentence. Human writers use it rarely, and almost never in a button or a headline.',
    fix: 'Split the sentence in two, or use a comma or a full stop.',
    sources: ['S2'],
    detect: copy.emDash
  },
  {
    id: 'curly-quotes',
    catalog: 'CP21',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 2,
    title: 'curly and straight quotes mixed',
    why: 'Generated text arrives with typographic quotes, then hand-written edits add straight ones. The mix shows that two authors touched the page.',
    fix: 'Pick one style and replace the other everywhere.',
    sources: ['S2'],
    detect: copy.curlyQuotes
  },
  {
    id: 'decor-arrows',
    catalog: 'CP23 K06',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 3,
    title: 'arrows and sparkles as decoration',
    why: 'An arrow on every button and a sparkle in front of every feature is a pattern models repeat. It adds no information.',
    fix: 'Drop the glyphs from labels. Keep one arrow where direction matters.',
    sources: ['S7'],
    detect: copy.decorArrows
  },
  {
    id: 'stock-words',
    catalog: 'CP27 P01 P02',
    group: Group.Copy,
    severity: Severity.Major,
    weight: 8,
    title: 'stock AI vocabulary',
    why: 'Words like seamless, robust, elevate and unlock show up far more in generated marketing copy than in what people write by hand.',
    fix: 'Say what the product does with a plain verb and a concrete noun.',
    sources: ['S2', 'S4'],
    detect: copy.stockWords
  },
  {
    id: 'not-x-but-y',
    catalog: 'CP26',
    group: Group.Copy,
    severity: Severity.Major,
    weight: 8,
    title: '"not X, it is Y" framing',
    why: 'Defining a thing by what it is not, then flipping to what it is, is the most recognisable rhythm of generated prose.',
    fix: 'State the claim once, directly, without the contrast.',
    sources: ['S2'],
    detect: copy.notXButY
  },
  {
    id: 'title-case-headings',
    catalog: 'CP24 T14',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 3,
    title: 'Title Case On Every Heading',
    why: 'Capitalising every word of every heading is a default, not a decision. Most modern product voices use sentence case.',
    fix: 'Use sentence case in headings and buttons.',
    sources: ['S1'],
    detect: copy.titleCaseHeadings
  },
  {
    id: 'emoji-bullets',
    catalog: 'CP29',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 4,
    title: 'emoji as list bullets',
    why: 'A rocket, a bolt and a lock in front of feature lines is the standard generated feature list.',
    fix: 'Use real icons from one set, or no marker at all.',
    sources: ['S1', 'S7'],
    detect: copy.emojiBullets
  },
  {
    id: 'emoji-in-copy',
    catalog: 'I01 I02',
    group: Group.Copy,
    severity: Severity.Blocker,
    weight: 8,
    title: 'emoji in headings and buttons',
    why: 'Emoji standing in for icons or emphasis is the fastest way a page reads as quickly assembled.',
    fix: 'Remove them from headings and buttons. Use an icon set if you need a symbol.',
    sources: ['S1', 'S2', 'S7'],
    detect: copy.emojiInCopy
  },
  {
    id: 'placeholder-copy',
    catalog: 'P05 P06',
    group: Group.Copy,
    severity: Severity.Blocker,
    weight: 12,
    title: 'unfinished copy and invented names',
    why: 'Lorem ipsum, John Doe and Acme Inc. mean the page shipped before anyone wrote the real content.',
    fix: 'Replace each one with real copy, a real name or a real customer.',
    sources: ['S1', 'S4'],
    detect: copy.placeholderCopy
  },
  {
    id: 'generic-ctas',
    catalog: 'P09',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 3,
    title: 'only generic button labels',
    why: 'Get started, Learn more and Sign up fit any product. When every button reads this way, nothing says what happens next.',
    fix: 'Name the action: download the editor, read the docs, open the demo.',
    sources: ['S3'],
    detect: copy.genericCtas
  },
  {
    id: 'throat-clearing',
    catalog: 'P10',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 4,
    title: 'throat-clearing openers',
    why: 'Welcome to, we are excited and in today\'s fast-paced world fill space before the point. Models open with them by habit.',
    fix: 'Delete the opener and start with the first useful sentence.',
    sources: ['S1', 'S2'],
    detect: copy.throatClearing
  },
  {
    id: 'colon-headlines',
    catalog: 'CP28',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 2,
    title: 'headlines built as "Topic: twist"',
    why: 'A colon in most headlines is a template: a label, then a reveal. Repeated, it becomes a tell.',
    fix: 'Write each headline as one plain statement.',
    sources: ['S2'],
    detect: copy.colonHeadlines
  },
  {
    id: 'ai-label',
    catalog: 'P12',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 3,
    title: '"AI-powered" as a feature label',
    why: 'Naming the technology instead of the benefit is how generated landing pages describe features.',
    fix: 'Describe what the user gets, not what runs underneath.',
    sources: ['S3'],
    detect: copy.aiLabel
  },
  {
    id: 'ellipsis-labels',
    catalog: 'CP22',
    group: Group.Copy,
    severity: Severity.Minor,
    weight: 2,
    title: 'ellipsis character in labels',
    why: 'A typographic ellipsis at the end of a heading or button is a generated flourish. It belongs to loading states only.',
    fix: 'End the label with a full stop or nothing.',
    sources: ['S2'],
    detect: copy.ellipsisLabels
  },

  {
    id: 'purple-gradient',
    catalog: 'C01',
    group: Group.Visual,
    severity: Severity.Blocker,
    weight: 12,
    title: 'purple or indigo gradient',
    why: 'Tailwind\'s indigo and violet ramps became the default brand colour of generated sites. A purple-to-blue gradient is the clearest sign.',
    fix: 'Pick one brand colour from your own palette and use a flat fill or a quiet tint.',
    sources: ['S1', 'S3', 'S13'],
    detect: visual.purpleGradient
  },
  {
    id: 'indigo-primary',
    catalog: 'C02',
    group: Group.Visual,
    severity: Severity.Major,
    weight: 7,
    title: 'Tailwind indigo as the primary colour',
    why: 'Buttons and links in indigo-500 or indigo-600 are what a model picks when no brand colour was given.',
    fix: 'Replace it with a colour that belongs to your brand and put it in a token.',
    sources: ['S4', 'S3', 'S13'],
    detect: visual.indigoPrimary
  },
  {
    id: 'gradient-text',
    catalog: 'T11',
    group: Group.Visual,
    severity: Severity.Major,
    weight: 6,
    title: 'gradient text on headlines',
    why: 'A gradient-filled headline dates a page to the first wave of AI startup sites.',
    fix: 'Use one solid colour for headlines.',
    sources: ['S1'],
    detect: visual.gradientText
  },
  {
    id: 'glassmorphism',
    catalog: 'K03',
    group: Group.Visual,
    severity: Severity.Major,
    weight: 6,
    title: 'frosted glass on many surfaces',
    why: 'Backdrop blur on cards, nav and modals alike is a default from component kits. It reads as one effect applied everywhere.',
    fix: 'Keep blur for one overlay at most and give other surfaces a solid fill.',
    sources: ['S1', 'S7'],
    detect: visual.glassmorphism
  },
  {
    id: 'glow-blobs',
    catalog: 'C13',
    group: Group.Visual,
    severity: Severity.Major,
    weight: 6,
    title: 'blurred glowing blobs',
    why: 'Large blurred circles behind the hero are decoration with no content. They show up on most generated landing pages.',
    fix: 'Remove them, or replace them with a real image or product shot.',
    sources: ['S2'],
    detect: visual.glowBlobs
  },
  {
    id: 'centred-everything',
    catalog: 'L01 L02',
    group: Group.Visual,
    severity: Severity.Major,
    weight: 7,
    title: 'everything is centred',
    why: 'When nearly every heading and paragraph is centred there is no alignment axis. The eye has nowhere to start.',
    fix: 'Left-align body copy and use centring for one or two moments only.',
    sources: ['S1', 'S3', 'S7'],
    detect: visual.centredEverything
  },
  {
    id: 'nested-cards',
    catalog: 'L07',
    group: Group.Visual,
    severity: Severity.Major,
    weight: 6,
    title: 'cards inside cards',
    why: 'A rounded, shadowed box inside another one is what happens when every group gets wrapped by default.',
    fix: 'Keep one container level and separate the inside with space or a rule.',
    sources: ['S1', 'S3'],
    detect: visual.nestedCards
  },
  {
    id: 'icon-feature-grid',
    catalog: 'L03 I05',
    group: Group.Visual,
    severity: Severity.Major,
    weight: 7,
    title: 'three icon columns of features',
    why: 'An icon, a two-word title and one sentence, repeated in a row of three, is the stock features section.',
    fix: 'Lead with the one feature that matters and show it with a real screenshot.',
    sources: ['S1', 'S2', 'S3'],
    detect: visual.iconFeatureGrid
  },
  {
    id: 'fake-logo-wall',
    catalog: 'I06 P06',
    group: Group.Visual,
    severity: Severity.Blocker,
    weight: 10,
    title: 'trusted-by row with placeholder brands',
    why: 'Acme, Globex and Initech are fake companies. A logo row of invented names says no real customer is behind it.',
    fix: 'Show real customers with permission, or remove the row.',
    sources: ['S1', 'S2'],
    detect: visual.fakeLogoWall
  },
  {
    id: 'pill-badge-hero',
    catalog: 'K04',
    group: Group.Visual,
    severity: Severity.Minor,
    weight: 3,
    title: 'pill badge above the headline',
    why: 'A small rounded chip saying "New" or "Now in beta" above the hero headline is a stock opener.',
    fix: 'Cut the chip, or move the news into the page where it earns its place.',
    sources: ['S7'],
    detect: visual.pillBadgeHero
  },

  {
    id: 'too-many-colors',
    catalog: 'C08',
    group: Group.System,
    severity: Severity.Major,
    weight: 6,
    title: 'too many distinct colours',
    why: 'More than sixteen saturated colours means colours were added per component, not drawn from a palette.',
    fix: 'Reduce to a brand colour, an accent and neutrals, and define them as tokens.',
    sources: ['S10'],
    detect: system.tooManyColors
  },
  {
    id: 'too-many-sizes',
    catalog: 'T03',
    group: Group.System,
    severity: Severity.Minor,
    weight: 3,
    title: 'too many font sizes',
    why: 'More than twelve sizes hides the hierarchy. A type scale has fewer steps than a page that grew by accident.',
    fix: 'Define a scale of five or six sizes and use only those.',
    sources: ['S3'],
    detect: system.tooManySizes
  },
  {
    id: 'too-many-radii',
    catalog: 'K01',
    group: Group.System,
    severity: Severity.Minor,
    weight: 3,
    title: 'too many corner radii',
    why: 'Seven or more radius values means each component picked its own roundness.',
    fix: 'Keep two or three radius tokens: small, medium and large.',
    sources: ['S1', 'S7'],
    detect: system.tooManyRadii
  },
  {
    id: 'overused-font',
    catalog: 'T01',
    group: Group.System,
    severity: Severity.Major,
    weight: 6,
    title: 'only an overused font',
    why: 'Inter, Roboto, Poppins and system fonts are the starter-template defaults. A page that uses only these has no typographic voice.',
    fix: 'Pair a distinct display face with a quiet body face.',
    sources: ['S1', 'S2', 'S3'],
    detect: system.overusedFont
  },
  {
    id: 'hardcoded-colors',
    catalog: 'C09',
    group: Group.System,
    severity: Severity.Minor,
    weight: 3,
    title: 'colours written inline, no tokens',
    why: 'Dozens of hex values and no CSS variables means a dark mode or a rebrand will break the page.',
    fix: 'Move colours into custom properties and reference them.',
    sources: ['S10'],
    detect: system.hardcodedColors
  }
];
