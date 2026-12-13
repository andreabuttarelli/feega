import { APP_URL, SIGN_IN_URL, SITE_URL } from '../../links';
import { USER_TEST_PATH } from '../index';

export { USER_TEST_PATH };

export const USER_TEST_META = {
  title: 'AI user test: why visitors don\'t buy | Feega',
  description: 'AI visitors use your site like real customers. See where they get stuck, who would buy and what to fix first, before real visitors leave.'
} as const;

export const USER_TEST_HERO = {
  heading: 'ai user test',
  lead: 'ai visitors use your site like real customers. you get a report on where they got stuck and what to fix first.',
  fine: 'free. paste it into your coding assistant, in the folder of your site.'
} as const;

export const USER_TEST_VIDEO = {
  src: '/video/swarm-test.mp4',
  poster: '/video/swarm-test-poster.webp',
  label: 'A team of AI visitors moving through a website in Feega'
} as const;

export const USER_TEST_NOTE = 'No account needed. The test runs in your own assistant.';

export const USER_TEST_OUTCOMES = [
  { title: 'where they get stuck', body: 'See the exact page and button where a visitor gave up.' },
  { title: 'who would buy, and why', body: 'Each visitor says if they would buy and what held them back.' },
  { title: 'what to fix first', body: 'Fixes ranked by how many visitors each one would help.' }
] as const;

export const USER_TEST_STEPS = [
  { title: 'describe your customers', body: 'Say who visits your site, or let Feega guess them from your pages.' },
  { title: 'ai visitors use your site', body: 'Each one has a goal, a device and a mood. You watch them move.' },
  { title: 'get a report with fixes', body: 'Where they got stuck, who would buy and what to change first.' }
] as const;

export type Visitor = { readonly name: string; readonly role: string; readonly device: string; readonly face: number };

export const USER_TEST_VISITORS: readonly Visitor[] = [
  { name: 'Ada', role: 'tours every page and leaves a note', device: 'on a desktop', face: 0 },
  { name: 'Bo', role: 'looks for the download link, fast', device: 'on a phone', face: 1 },
  { name: 'Cleo', role: 'checks pricing before she signs up', device: 'on a phone', face: 2 }
];

export const USER_TEST_VISITORS_NOTE = 'Ada, Bo and Cleo ran on our own site. Yours are made for your customers.';

export const USER_TEST_SKILL = 'feega-test';

export const USER_TEST_PLUGIN_URL = 'https://docs.feega.app/more/connect-your-agent-via-mcp/';

export const USER_TEST_PROMPT = [
  'Test this app with AI personas using Feega.',
  '',
  '1. Open Feega on this project: run npx feega in the app folder, or use the Feega plugin if it is installed.',
  `2. Use the ${USER_TEST_SKILL} skill.`,
  '3. Generate the flows: the routes and the main goals, like signup, pricing and checkout.',
  '4. Create 3 or 4 personas with different goals, devices and patience. Include a sceptic and a phone user.',
  '5. Run the tests with a few teams of personas, one team after the other.',
  '6. Report back: where each persona got stuck, who would buy and why, and the top fixes ranked by how many personas they hit.'
].join('\n');

export const USER_TEST_CLAUDE_URL = `https://claude.ai/code/new?q=${encodeURIComponent(USER_TEST_PROMPT)}`;

export const USER_TEST_CLOUD_URL = `${APP_URL}/app/cloud`;

export const USER_TEST_SIGN_IN_URL = `${SIGN_IN_URL}?next=${encodeURIComponent('/app/cloud')}`;

export enum PlaceStatus {
  Works = 'works today',
  Soon = 'coming soon',
  Invite = 'invite only'
}

export type RunPlace = { readonly title: string; readonly body: string; readonly status: PlaceStatus; readonly note: string };

export const USER_TEST_PLACES: readonly RunPlace[] = [
  { title: 'on your computer', body: 'Your developer runs it with their coding assistant.', status: PlaceStatus.Works, note: 'It uses their own assistant plan, nothing extra to pay Feega.' },
  { title: 'from your phone or browser', body: 'Start it from Claude on the web or mobile.', status: PlaceStatus.Soon, note: 'We have not verified this yet, so we do not promise it.' },
  { title: 'feega cloud', body: 'Open your site in the browser and test it there, with nothing installed.', status: PlaceStatus.Invite, note: 'Invite only today.' }
];

export const USER_TEST_PROOF = {
  heading: 'we tested our own site',
  lead: 'Two AI visitors toured nine pages of www.feega.app. Neither got what they came for. This is what they found.',
  contrast: { title: 'our buttons are hard to read', body: 'The orange "sign in" and "Start free" buttons scored 3.27:1. The minimum is 4.5:1. It showed up on every page.', measured: '3.27:1', needed: '4.5:1' },
  taps: {
    title: 'our links are tiny on a phone',
    body: 'On a phone these were too small to tap. A visitor needs at least 32px.',
    needed: 32,
    items: [
      { label: 'feega', px: 22 },
      { label: 'VS Code', px: 24 },
      { label: 'GitHub', px: 17 },
      { label: 'what\'s new', px: 16 }
    ]
  },
  note: 'Real results from our own run: two visitors, nine pages.'
} as const;

export const USER_TEST_FAQ = [
  { q: 'What is an AI user test?', a: 'AI visitors, each with a goal, a device and a mood, use your site the way a customer would. They report where they got stuck, who would buy and what to fix first.' },
  { q: 'Do I need an account?', a: 'No. The test runs in your own coding assistant, on your computer. Signing in is only for Feega Cloud.' },
  { q: 'Does it cost anything?', a: 'Feega charges nothing for it. The assistant you already use bills you as it always does.' },
  { q: 'Does my site have to be live?', a: 'No. It runs on your local app, so you can test a change before anyone sees it.' },
  { q: 'Can I run it from my phone?', a: 'Not yet. You can try the prompt in Claude on the web, but we have not verified that, so we do not promise it.' }
] as const;

export const USER_TEST_CTA = {
  heading: 'see your site through their eyes',
  lead: 'Signing in is optional. Testing on your computer works without an account.',
  label: 'sign in'
} as const;

export const USER_TEST_APP_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'AI user test',
  url: `${SITE_URL}${USER_TEST_PATH}`,
  description: USER_TEST_META.description,
  applicationCategory: 'DesignApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires a modern web browser',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
  publisher: { '@type': 'Organization', name: 'Feega', url: `${SITE_URL}/` }
} as const;
