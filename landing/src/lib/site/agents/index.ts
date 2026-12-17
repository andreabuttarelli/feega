import type { LogoId } from '../surface/logos';
import type { Meta, Question } from '../surface/surface';

export const AGENTS_PATH = '/agents';

export const SKILL_COMMAND = 'npx skills add andreabuttarelli/feega';

export const AGENTS_META: Meta = {
  title: 'Feega works with your coding agent',
  description: 'Claude Code, Codex, Cursor and 15 more coding agents work next to Feega. You design visually, they write code, and both edit the same files. Free.'
};

export const AGENTS_HERO = {
  heading: 'you design. your agent codes.',
  lead: 'Feega has no AI of its own. It sits next to the coding agent you already use. Click an element, ask in plain words, and the change lands in your source.',
  fine: 'Free and open source. Runs on your own subscription. No credits.'
} as const;

export const AGENTS_SHOT = {
  src: '/img/integrations/vscode-shot-agent.webp',
  width: 1600,
  height: 900,
  alt: 'The Feega panel in VS Code on a perfume shop page. The hero button is selected, and Claude Code in the side chat has edited Hero.svelte to make it match the pricing button.',
  caption: 'Claude Code in the Feega panel, with the selected button attached'
} as const;

export const CHAT_HEADING = 'talk to the agent you already have';

export const CHAT_LEAD = 'The Agents panel is a chat with the coding agent installed on your machine, with the selected element attached. Feega finds the ones you have and lists the rest.';

export const CHAT_AGENTS: readonly string[] = [
  'Claude Code',
  'Codex',
  'OpenCode',
  'Gemini CLI',
  'Grok Build',
  'Cursor Agent',
  'GitHub Copilot',
  'Goose',
  'Qwen Code',
  'Kiro',
  'Pi',
  'Devin',
  'Augment',
  'Cline',
  'Kimi CLI',
  'Qoder',
  'Factory Droid',
  'Mistral Vibe'
];

export const CHAT_LOGOS: Readonly<Record<string, LogoId>> = {
  'Claude Code': 'Claude',
  Codex: 'Codex',
  'Cursor Agent': 'Cursor',
  'GitHub Copilot': 'Copilot'
};

export const SETUP_HEADING = 'add Feega to your agent';

export const SETUP_LEAD = 'One skill teaches any agent how to set a project up for Feega. Plugins add the Feega tools to the agents that have a plugin system.';

export type SetupRow = { readonly name: string; readonly logo?: LogoId; readonly how: string; readonly doc: string };

export const AGENT_SETUP: readonly SetupRow[] = [
  { name: 'Claude Code', logo: 'Claude', how: 'A plugin with the skill and the connector.', doc: '/more/ai-agents/' },
  { name: 'Codex', logo: 'Codex', how: 'A plugin from the same repo.', doc: '/integrations/codex-plugin/' },
  { name: 'Cursor', logo: 'Cursor', how: 'The plugin, or the server in mcp.json.', doc: '/integrations/cursor-plugin/' },
  { name: 'GitHub Copilot', logo: 'Copilot', how: 'A plugin for the Copilot CLI and VS Code.', doc: '/integrations/github-copilot/' },
  { name: 'Antigravity', how: 'A plugin for agy and the IDE.', doc: '/integrations/antigravity/' },
  { name: 'Kiro', how: 'A Kiro power from the repo.', doc: '/integrations/kiro/' },
  { name: 'Goose', how: 'One deeplink.', doc: '/integrations/goose/' },
  { name: 'Zed', logo: 'Zed', how: 'A context server in settings.', doc: '/integrations/zed/' },
  { name: 'Warp', logo: 'Warp', how: 'A project file or the MCP page.', doc: '/integrations/warp/' }
];

export const POWERS_HEADING = 'what your agent can do with Feega';

export type PowerTool = { readonly name: string; readonly source: string };

export type Power = { readonly id: string; readonly title: string; readonly body: string; readonly tools: readonly PowerTool[] };

const MCP_SOURCE = 'npx/src/mcp';

const tool = (name: string, file: string): PowerTool => ({ name, source: `${MCP_SOURCE}/${file}.ts` });

export const AGENT_POWERS: readonly Power[] = [
  {
    id: 'select',
    title: 'read what you selected',
    body: 'The element you click arrives as a file and line, with its selector, component and view. No describing the button in words.',
    tools: [tool('feega_selection', 'local-tools'), tool('feega_context', 'local-tools')]
  },
  {
    id: 'see',
    title: 'look at the page',
    body: 'It sees the page on desktop, tablet and phone, finds what is wrong, and compares a variant with the base before you apply anything.',
    tools: [tool('feega_look', 'loop-tools'), tool('feega_check', 'loop-tools'), tool('feega_compare', 'loop-tools')]
  },
  {
    id: 'changes',
    title: 'follow your edits',
    body: 'It reads the visual edits you made, with the files each touched, and can apply the session as one commit or open a pull request.',
    tools: [tool('feega_changes', 'local-tools'), tool('feega_session_apply', 'edit-tools'), tool('feega_edit_open_pr', 'edit-tools')]
  },
  {
    id: 'team',
    title: 'work as a team',
    body: 'Every agent in the project knows its teammates and can message one and get an answer back, without you relaying it.',
    tools: [tool('feega_team', 'team-tools'), tool('feega_message_agent', 'team-tools')]
  },
  {
    id: 'apps',
    title: 'use your team apps',
    body: 'It searches and runs the tools of the apps your team connected, such as analytics, and answers from real data.',
    tools: [tool('feega_find_app_tools', 'app-tools'), tool('feega_run_app_tool', 'app-tools')]
  },
  {
    id: 'review',
    title: 'send a review link',
    body: 'It hands you a link that opens the change in Feega Cloud on any device, so a reviewer sees it before it merges.',
    tools: [tool('feega_review_link', 'local-tools')]
  }
];

export const TEAM_HEADING = 'a team of agents in every project';

export const TEAM_LEAD = 'Each agent is one markdown file in .feega/agents, with a role and a provider. New projects start with four, on the coding agent you have installed.';

export type Teammate = { readonly name: string; readonly role: string };

export const AGENT_TEAM: readonly Teammate[] = [
  { name: 'Designer', role: 'UI, UX, copy, accessibility and translated texts. Leads the team.' },
  { name: 'Developer', role: 'Design system, performance, errors, responsive and QA.' },
  { name: 'SEO & GEO', role: 'Meta, schema, citable content, languages and what AI agents read.' },
  { name: 'Growth', role: 'Works on real analytics data.' }
];

export const AGENTS_STEPS = [
  { title: 'install the skill', body: 'Run the command once. It works in Claude Code, Cursor, Codex and other agents that read skills.' },
  { title: 'open Feega on your app', body: 'Run npx feega in the project, or open it from the VS Code panel.' },
  { title: 'ask in plain words', body: 'Select an element, say what you want, and review the diff in Changes.' }
] as const;

export const AGENTS_FAQ: readonly Question[] = [
  {
    q: 'Does Feega include an AI model?',
    a: 'No. Feega has no AI of its own and charges nothing for AI. Your agent runs on your own subscription and login.'
  },
  {
    q: 'Which agents work with Feega?',
    a: 'The Agents panel talks to 18 coding agents, including Claude Code, Codex, Cursor Agent, GitHub Copilot, OpenCode, Gemini CLI and Goose. Many more reach Feega through MCP, which any client that supports it can use.'
  },
  {
    q: 'What do I need to install?',
    a: 'Nothing for the chat panel besides the agent itself. Claude Code, Codex and Pi use a small open-source adapter that Feega downloads once from npm into its own folder, never globally.'
  },
  {
    q: 'Can the agent see the page?',
    a: 'Yes. It can look at a page on desktop, tablet and phone and find its problems. That needs a headless Chrome on your machine, and the tool says so when there is none.'
  },
  {
    q: 'Will the agent overwrite my edits?',
    a: 'Every edit is a file change you can review in Changes and undo. Agents work in a page variant when they design, so your files stay as they are until you apply.'
  },
  {
    q: 'How many agents can run at once?',
    a: 'Agents can message each other up to 4 messages deep, and 8 messages for each message of yours. Stop in any chat of the chain stops all of it.'
  }
];

export const AGENTS_CTA = {
  heading: 'give your agent a designer',
  text: 'Install the skill, open Feega on your app, and let your agent and your eyes work on the same files.'
} as const;
