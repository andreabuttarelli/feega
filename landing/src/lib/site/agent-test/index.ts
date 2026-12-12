import { APP_URL, SIGN_IN_URL } from '../links';

export const AGENT_TEST_PATH = '/test';

export const AGENT_TEST_META = {
  title: 'Find out why visitors don\'t buy | Feega',
  description: 'AI visitors use your site like real customers. See where they get stuck, who would buy and what to fix first, before real visitors leave.'
} as const;

export const AGENT_TEST_HERO = {
  eyebrow: 'test with ai visitors',
  heading: 'find out why visitors don\'t buy, before they leave',
  lead: 'AI visitors use your site like real customers. You get a report on where they got stuck and what to fix first.',
  cta: 'test my site'
} as const;

export const AGENT_TEST_VIDEO = {
  src: '/video/swarm-test.mp4',
  poster: '/video/swarm-test-poster.webp',
  label: 'A team of AI visitors moving through a website in Feega'
} as const;

export const AGENT_TEST_OUTCOMES = [
  { number: '01', title: 'where they get stuck', body: 'See the exact page and button where a visitor gave up.' },
  { number: '02', title: 'who would buy, and why', body: 'Each visitor says if they would buy and what held them back.' },
  { number: '03', title: 'what to fix first', body: 'Fixes ranked by how many visitors each one would help.' }
] as const;

export const AGENT_TEST_STEPS = [
  { title: 'describe your customers', body: 'Say who visits your site, or let Feega guess them from your pages.' },
  { title: 'ai visitors use your site', body: 'Each one has a goal, a device and a mood. You watch them move.' },
  { title: 'get a report with fixes', body: 'Where they got stuck, who would buy and what to change first.' }
] as const;

export type Visitor = { name: string; role: string; device: string; face: number };

export const AGENT_TEST_VISITORS: readonly Visitor[] = [
  { name: 'Ada', role: 'tours every page and leaves a note', device: 'on a desktop', face: 0 },
  { name: 'Bo', role: 'looks for the download link, fast', device: 'on a phone', face: 1 },
  { name: 'Cleo', role: 'checks pricing before she signs up', device: 'on a phone', face: 2 }
];

export const AGENT_TEST_VISITORS_NOTE = 'Ada, Bo and Cleo ran on our own site. Yours are made for your customers.';

export const SKILL_NAME = 'feega-test';

export const PLUGIN_INSTALL_URL = 'https://docs.feega.app/more/connect-your-agent-via-mcp/';

export const AGENT_TEST_PROMPT = [
  'Test this app with AI personas using Feega.',
  '',
  '1. Open Feega on this project: run npx feega in the app folder, or use the Feega plugin if it is installed.',
  `2. Use the ${SKILL_NAME} skill.`,
  '3. Generate the flows: the routes and the main goals, like signup, pricing and checkout.',
  '4. Create 3 or 4 personas with different goals, devices and patience. Include a sceptic and a phone user.',
  '5. Run the tests with a few teams of personas, one team after the other.',
  '6. Report back: where each persona got stuck, who would buy and why, and the top fixes ranked by how many personas they hit.'
].join('\n');

export const CLAUDE_WEB_PROMPT_URL = `https://claude.ai/code/new?q=${encodeURIComponent(AGENT_TEST_PROMPT)}`;

export const SIGN_IN_NEXT = '/app/cloud';

export const AGENT_TEST_SIGN_IN_URL = `${SIGN_IN_URL}?next=${encodeURIComponent(SIGN_IN_NEXT)}`;

export const AGENT_TEST_CLOUD_URL = `${APP_URL}/app/cloud`;

export const AGENT_TEST_DEV = {
  heading: 'for your developer',
  lead: 'Paste this into Claude Code, Cursor or Codex, in the folder of your site. It sets everything up and runs the test.',
  plugin: 'get the Feega plugin'
} as const;

export type RunPlace = {
  title: string;
  body: string;
  status: 'works' | 'soon' | 'invite';
  note: string;
};

export const AGENT_TEST_PLACES_HEADING = 'where it runs';

export const AGENT_TEST_PLACES: readonly RunPlace[] = [
  {
    title: 'on your computer',
    body: 'Your developer runs it with their coding assistant.',
    status: 'works',
    note: 'It uses their own assistant plan, nothing extra to pay Feega.'
  },
  {
    title: 'from your phone or browser',
    body: 'Start it from Claude on the web or mobile.',
    status: 'soon',
    note: 'We have not verified this yet, so we do not promise it.'
  },
  {
    title: 'feega cloud',
    body: 'Open your site in the browser and test it there, with nothing installed.',
    status: 'invite',
    note: 'Invite only today.'
  }
];

export const AGENT_TEST_PROOF = {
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

export const AGENT_TEST_CTA = {
  heading: 'see your site through their eyes',
  lead: 'Signing in is optional. Testing on your computer works without an account.'
} as const;
