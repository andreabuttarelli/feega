import type { LogoId } from '../surface/logos';
import type { Meta, Question, Sourced } from '../surface/surface';

export const AGENTS_PATH = '/agents';

export const SKILL_COMMAND = 'npx skills add andreabuttarelli/feega';

export const AGENTS_META: Meta = {
  title: 'A team of agents inside your Feega project',
  description: 'Designer, Developer, SEO & GEO and Growth live in every Feega project. They know each other, message each other and run on your own coding agent.'
};

export const AGENTS_HERO = {
  heading: 'a team in every project',
  lead: 'Every Feega project starts with four agents. Each one knows its teammates, can message them and gets the answer back, without you relaying it.',
  fine: 'Runs on the coding agent and login you already use. Feega adds no model and no billing.'
} as const;

export const TEAM_COMMAND = 'npx feega';

export const AGENTS_SHOT = {
  src: '/img/integrations/vscode-shot-agent.webp',
  width: 1600,
  height: 900,
  alt: 'The Feega panel in VS Code on a perfume shop page. The hero button is selected, and Claude Code in the side chat has edited Hero.svelte to make it match the pricing button.',
  caption: 'An agent chat in the Feega panel, with the selected button attached'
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
  'GitHub Copilot': 'Copilot',
  OpenCode: 'OpenCode',
  'Grok Build': 'Grok',
  Goose: 'Goose',
  Kiro: 'Kiro'
};

export const SETUP_HEADING = 'add Feega to your own agent';

export const SETUP_LEAD = 'One skill teaches any agent how to set a project up for Feega. Plugins add the Feega tools to the agents that have a plugin system.';

export type SetupRow = { readonly name: string; readonly logo: LogoId; readonly how: string; readonly doc: string };

export const AGENT_SETUP: readonly SetupRow[] = [
  { name: 'Claude Code', logo: 'Claude', how: 'A plugin with the skill and the connector.', doc: '/more/ai-agents/' },
  { name: 'Codex', logo: 'Codex', how: 'A plugin from the same repo.', doc: '/integrations/codex-plugin/' },
  { name: 'Cursor', logo: 'Cursor', how: 'The plugin, or the server in mcp.json.', doc: '/integrations/cursor-plugin/' },
  { name: 'GitHub Copilot', logo: 'Copilot', how: 'A plugin for the Copilot CLI and VS Code.', doc: '/integrations/github-copilot/' },
  { name: 'Antigravity', logo: 'Antigravity', how: 'A plugin for agy and the IDE.', doc: '/integrations/antigravity/' },
  { name: 'Kiro', logo: 'Kiro', how: 'A Kiro power from the repo.', doc: '/integrations/kiro/' },
  { name: 'Goose', logo: 'Goose', how: 'One deeplink.', doc: '/integrations/goose/' },
  { name: 'Zed', logo: 'Zed', how: 'A context server in settings.', doc: '/integrations/zed/' },
  { name: 'Warp', logo: 'Warp', how: 'A project file or the MCP page.', doc: '/integrations/warp/' }
];

export const POWERS_HEADING = 'what an outside agent can do with Feega';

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

export const TEAM_HEADING = 'meet the team';

export const TEAM_LEAD = 'New projects get these four, on the coding agent you have installed. Agents you create or edit are never touched.';

export type Teammate = { readonly name: string; readonly role: string };

export const AGENT_TEAM: readonly Teammate[] = [
  { name: 'Designer', role: 'UI, UX, copy, accessibility and translated texts. Leads the team.' },
  { name: 'Developer', role: 'Design system, performance, errors, responsive and QA.' },
  { name: 'SEO & GEO', role: 'Meta, schema, citable content, languages and what AI agents read.' },
  { name: 'Growth', role: 'Works on real analytics data.' }
];

export const TALK_HEADING = 'how they talk';

export const TALK_LEAD = 'Two tools, available to an agent inside its Feega chat. The message goes to the latest chat of that agent in the project, or starts one in the background.';

export type Talk = { readonly title: string; readonly body: string; readonly tool?: PowerTool };

export const AGENT_TALK: readonly Talk[] = [
  {
    title: 'they know each other',
    body: 'A chat starts with a short Your team list: every other agent with its name, role and provider. Add, rename or remove an agent and the others are told on their next message.',
    tool: tool('feega_team', 'team-tools')
  },
  {
    title: 'they ask and get answers',
    body: 'One agent messages another by name. With wait, the reply comes back in the same call. Without it, the reply arrives later in the sender chat and starts a new turn.',
    tool: tool('feega_message_agent', 'team-tools')
  },
  {
    title: 'you see who is talking',
    body: 'A message from another agent is drawn apart from yours, with the sender avatar and From Designer, or Reply from Designer. Nothing notifies you unless a request needs your permission.',
    tool: { name: 'Reply from', source: 'inspect/src/agents/team-roster.ts' }
  }
];

export const DISPATCH = {
  heading: 'they start on the worst problems',
  body: 'When the project opens, the Designer starts on the worst problems Feega finds, within the daily limit of automatic fixes. Each problem goes to the agent for its kind: design to the Designer, errors and phone layout to the Developer, links to SEO & GEO.'
} as const;

export const LIMITS_HEADING = 'bounded by design';

export const LIMITS_LEAD = 'Agents run on your own subscription, so a conversation has limits.';

export const AGENT_LIMITS_SOURCE: Sourced = { source: 'inspect/src/agents/team.ts', needle: 'maxDepth: 4, maxMessages: 8' };

export const AGENT_LIMITS = [
  { title: '4 agents deep', body: 'No chain counted from your message goes past four agents.' },
  { title: '8 messages', body: 'For one message of yours, agents send each other at most eight.' },
  { title: 'no loops', body: 'Messaging yourself, or an agent already in the chain, is refused with the reason sent back.' },
  { title: 'one stop', body: 'Stop in any chat of the chain cancels every working agent and delivers nothing further.' }
] as const;

export const FILES = {
  heading: 'an agent is a markdown file',
  body: 'Each agent lives in .feega/agents/<slug>.md, with a name, a role and a provider. It is in your repo, so the team travels with the project.'
} as const;

export const AGENTS_DIR_SOURCE: Sourced = { source: 'inspect/src/agents/agent-def.ts', needle: ".feega/agents" };

export const EXTERNAL_HEADING = 'runs on your own coding agent';

export const AGENTS_STEPS = [
  { title: 'open Feega on your app', body: 'Run npx feega in the project, or open it from the VS Code panel. The team is there.' },
  { title: 'pick an agent', body: 'Open Agents in the left rail, choose the Designer or any teammate, and select an element.' },
  { title: 'let them work together', body: 'Ask in plain words. They message each other, and you review the diff in Changes.' }
] as const;

export const AGENTS_FAQ: readonly Question[] = [
  {
    q: 'Does Feega include an AI model?',
    a: 'No. Feega has no AI of its own and adds no model, key or billing. The team runs on the coding agent and login you already use.'
  },
  {
    q: 'Which agents are in the team?',
    a: 'The Designer, who leads, the Developer, SEO & GEO and Growth. You can create more, rename them or remove them, since each one is a file in .feega/agents.'
  },
  {
    q: 'Can agents talk to each other without me?',
    a: 'Yes. Each one can message a teammate and get an answer. A chain goes at most four agents deep and eight messages for each message of yours.'
  },
  {
    q: 'How do I stop them?',
    a: 'Press Stop in any chat of the chain. Every working agent is cancelled and no further message is delivered. A new message from you starts a fresh count.'
  },
  {
    q: 'Which coding agents can they run on?',
    a: 'Claude Code, Codex, Cursor Agent, GitHub Copilot, OpenCode, Gemini CLI, Goose and 11 more, 18 in all. Agent messages only work in chats opened from Feega.'
  },
  {
    q: 'Can I use my own agent outside Feega?',
    a: 'Yes. Install the skill, and connect the Feega MCP server. Your agent can then read your selection and look at the page.'
  }
];

export const AGENTS_CTA = {
  heading: 'put the team to work',
  text: 'Open Feega on your app and the four agents are already there.'
} as const;
