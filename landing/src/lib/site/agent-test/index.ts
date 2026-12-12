import { APP_URL, SIGN_IN_URL } from '../links';

export const AGENT_TEST_PATH = '/test';

export const AGENT_TEST_META = {
  title: 'Test your app with AI personas | Feega',
  description: 'Send AI personas through your app. See where they get stuck and who would buy. Your coding agent runs it with the feega-test skill.'
} as const;

export const AGENT_TEST_HERO = {
  eyebrow: 'persona testing',
  heading: 'send ai personas through your app',
  lead: 'See where they get stuck and who would buy. Your coding agent does the work, Feega draws the cursors, the moods and the report.'
} as const;

export const AGENT_TEST_VIDEO = {
  src: '/video/swarm-test.mp4',
  poster: '/video/swarm-test-poster.webp',
  label: 'A team of AI personas moving through a web app in Feega'
} as const;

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

export const AGENT_TEST_PROMPT_STEP = {
  heading: 'one prompt',
  lead: 'Paste it into your coding agent, in the folder of your app. It needs the Feega plugin for its skill, or the local Feega server for its tools.'
} as const;

export type RunPlace = {
  title: string;
  body: string;
  status: 'works' | 'soon' | 'invite';
  note: string;
};

export const AGENT_TEST_PLACES: readonly RunPlace[] = [
  {
    title: 'on your machine',
    body: 'Claude Code desktop, Cursor or Codex, in your project folder. Feega runs next to your dev server.',
    status: 'works',
    note: 'Personas use your own agent tokens: each takes up to 12 steps.'
  },
  {
    title: 'claude code on mobile or web',
    body: 'Claude Code in its cloud sandbox, started from your phone or the browser.',
    status: 'soon',
    note: 'Not verified yet. Feega needs a dev server and a browser inside the sandbox, and we have not tested that.'
  },
  {
    title: 'feega cloud',
    body: 'Open a GitHub repo in the browser and test it there, with nothing installed.',
    status: 'invite',
    note: 'Invite only today. Request access or sign in.'
  }
];

export const AGENT_TEST_PROOF = {
  heading: 'we tested our own landing',
  lead: 'Two personas toured nine pages of www.feega.app, one on a desktop and one on a phone. Neither got what they came for. Here is what they found.',
  findings: [
    { stat: '3.27:1', title: 'orange buttons read too faintly', body: 'The "sign in" and "Start free" buttons scored 3.27:1 contrast, under the 4.5:1 minimum. Ada hit it on every page she visited.' },
    { stat: '15 to 24px', title: 'tap targets are too small on a phone', body: 'The wordmark was 22px tall, "VS Code" 24px, "what\'s new" 16px and "GitHub" 17px, all under the 32px Bo needed to tap them.' }
  ],
  note: 'Source: our own run on the local landing, two personas, nine pages.'
} as const;
