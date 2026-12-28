import { CardKind } from '../../../packages/swipe-model/src';
import { paletteFor } from '../../src/ui/deck/palette';
import type { Look } from '../../src/state/project-face';
import { FallbackHero, LetterHero, PageHero, SpotHero, boxIn, type PictureShots } from '../../src/ui/deck/Heroes';
import type { CardData, HeroSize, Tally } from '../../src/ui/deck/types';
import { Load } from '../../src/ui/use-load';
import { PRICING_BUY, homeAfter, homeBefore, pricing } from './pages';

const noop = () => undefined;

const ORANGE_LOOK: Look = { shape: 2, color: 0, face: 3, seed: 1 };
const TEAL_LOOK: Look = { shape: 5, color: 5, face: 1, seed: 2 };
const BLUE_LOOK: Look = { shape: 8, color: 12, face: 6, seed: 3 };
const GREEN_LOOK: Look = { shape: 0, color: 3, face: 4, seed: 4 };
const HOME_CROP = { before: { zoom: 1.05, focusY: 0 }, after: { zoom: 1.05, focusY: 0 } };
const PRICING_CROP = { zoom: 1.12, focusY: 0.76 };

export enum Shots {
  Ready = 'ready',
  Loading = 'loading',
  Failed = 'failed'
}

const SHOTS: Record<Shots, PictureShots> = {
  [Shots.Ready]: { state: Load.Ready, pictures: { before: { uri: homeBefore }, after: { uri: homeAfter } } },
  [Shots.Loading]: { state: Load.Loading },
  [Shots.Failed]: { state: Load.Failed, reason: 'The computer did not answer in time.' }
};

const detailsHome = `## What changes

The headline on the home page goes from 11 words to 4. The **Order now** button moves up, so it shows on the first screen of a phone.

## Why

- On a phone the button used to sit below the first screen
- The old line said the same thing twice

## Files

- \`src/routes/+page.svelte\` 14 lines
- \`src/lib/Hero.svelte\` 9 lines
- \`src/lib/hero.css\` 6 lines

## If you change your mind

Open the change and tap Undo. The old files come back as they were.
`;

const detailsMail = `## The email

Sent from your account to **dana@hostingco.example**.

> Hi Dana, please renew our domain for another year before 3 January. Same card as last time. Thanks, Ana

## Before you send

- The domain expires on 3 January
- Renewing costs the same as last year

## After you send

It cannot be taken back. Nobody else is copied.
`;

const detailsProblem = `## What is wrong

On phones narrower than 400 px the cookie banner covers the **Buy** button on the Bread club page. Nobody can buy until they accept.

## What the agent would do

- Move the banner below the plans
- Keep it out of the way of the button

## Files

- \`src/lib/Cookies.svelte\`
- \`src/routes/club/+page.svelte\`

Nothing changes until you approve the fix.
`;

const detailsWork = `## What was done

The menu page was rewritten with four sections and a price on every item.

## Checked

- 7 of 7 checks passed
- Looks right at 375 and 1280 px
`;

export function pageCard(shots: Shots, open: () => void = noop): CardData {
  return {
    id: 'page',
    kind: CardKind.PageChange,
    agent: 'Claude Code',
    look: ORANGE_LOOK,
    project: 'rye-bakery',
    title: 'Shorter headline on the home page',
    brief: { ask: 'Shorten the home headline and move the order button up?', ifYes: 'The new wording is saved in your project files.', afterwards: 'Nothing goes online until you publish. You can undo it.' },
    yesLabel: 'Apply to the project',
    yesWord: 'Apply',
    hero: (size: HeroSize) => <PageHero shots={SHOTS[shots]} colors={paletteFor(ORANGE_LOOK)} size={size} clear={size.clear} crop={HOME_CROP} onOpen={open} onRetry={noop} />,
    details: detailsHome
  };
}

export const outsideCard: CardData = {
  id: 'outside',
  kind: CardKind.Outside,
  agent: 'Codex',
  look: TEAL_LOOK,
  project: 'harbour-notes',
  title: 'Email about the domain renewal',
  brief: { ask: 'Email Dana to renew the domain before 3 January?', ifYes: 'Sends the email below from your account, right now.', afterwards: 'Leaves your computer. It cannot be taken back.' },
  yesLabel: 'Send the email',
  yesWord: 'Send',
  hero: (size: HeroSize) => <LetterHero colors={paletteFor(TEAL_LOOK)} size={size} letter={{ to: 'dana@hostingco.example', subject: 'Renewing rye-bakery.example', lines: ['Hi Dana,', 'Please renew our domain for another year before 3 January.', 'Thanks, Ana'] }} />,
  details: detailsMail
};

export const problemCard: CardData = {
  id: 'problem',
  kind: CardKind.Problem,
  agent: 'Gemini',
  look: BLUE_LOOK,
  project: 'atlas-shop',
  title: 'The Buy button is hidden on small phones',
  brief: { ask: 'Fix the Buy button that a banner hides on small phones?', ifYes: 'The agent edits 2 files, then shows you the result.', afterwards: 'Nothing is applied until you approve the fix.' },
  yesLabel: 'Ask the agent to fix it',
  yesWord: 'Fix',
  hero: (size: HeroSize) => <SpotHero picture={{ uri: pricing }} size={size} crop={PRICING_CROP} box={boxIn(size, PRICING_CROP, PRICING_BUY)} note="The banner covers Buy" />,
  details: detailsProblem
};

export const workCard: CardData = {
  id: 'work',
  kind: CardKind.AgentWork,
  agent: 'Designer',
  look: GREEN_LOOK,
  project: 'garden-docs',
  title: 'Menu page rewritten',
  brief: { ask: 'Keep the new menu page the agent wrote?', ifYes: 'The 3 new files are saved in your project.', afterwards: 'All 7 checks passed. Nothing is online yet.' },
  yesLabel: 'Apply to the project',
  yesWord: 'Apply',
  hero: (size: HeroSize) => <FallbackHero look={GREEN_LOOK} colors={paletteFor(GREEN_LOOK)} size={size} />,
  details: detailsWork
};

export const DETAIL_ROWS = [
  { label: 'src/routes/+page.svelte', value: 14 },
  { label: 'src/lib/Hero.svelte', value: 9 },
  { label: 'src/lib/hero.css', value: 6 }
];

const SECOND_MS = 1000;
export const MEASURED_MS = [11, 14, 9, 17, 12, 15, 10].map((seconds) => seconds * SECOND_MS);

export const TALLY: Tally = { applied: 2, sent: 1, declined: 1, later: 0 };
export const TOOK = 'It took about 2 minutes';
