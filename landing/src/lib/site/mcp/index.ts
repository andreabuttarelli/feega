import { CLAUDE_CODE_COMMAND, MCP_CLIENT_CONFIG, MCP_URL, claudeConnectorLink } from '../../../../../packages/connect/src/connect';
import type { Floater } from '../surface/float';
import type { LogoId } from '../surface/logos';
import type { Meta, Question, Sourced } from '../surface/surface';

export const MCP_PATH = '/mcp';

export { MCP_URL };

export const MCP_META: Meta = {
  title: 'Connect Claude, Cursor and Codex to Feega with MCP',
  description: 'Add the Feega MCP server to Claude, Claude Code, Cursor, Codex, Goose, Zed or Warp. Sign in once and your agent reads your selection and edits your code.'
};

export const MCP_HERO = {
  heading: 'one server for every agent',
  lead: 'Connect Claude, Cursor, Codex and any MCP client to Feega. Your agent reads what you selected, looks at the page and edits your files.',
  fine: 'Sign in through OAuth in the browser. There is no token to paste.'
} as const;

export enum ServerKind {
  Remote = 'remote',
  Local = 'local'
}

export const SERVER_LABELS: Readonly<Record<ServerKind, string>> = {
  [ServerKind.Remote]: 'remote, signs in',
  [ServerKind.Local]: 'local, on your machine'
};

export type Config = { readonly code: string; readonly file: string; readonly source: string };

export type Client = {
  readonly id: string;
  readonly name: string;
  readonly logo?: LogoId;
  readonly configs: Readonly<Partial<Record<ServerKind, Config>>> & { readonly remote: Config };
  readonly action?: { readonly label: string; readonly href: string };
};

const CONNECT_DOC = 'web-docs/src/content/docs/more/connect-your-agent-via-mcp.md';
const CLAUDE_DOC = 'web-docs/src/content/docs/more/use-feega-from-claude.md';
const integration = (slug: string): string => `web-docs/src/content/docs/integrations/${slug}.md`;

const json = (value: unknown): string => JSON.stringify(value, null, 2);

const LOCAL_COMMAND = { command: 'npx', args: ['-y', 'feega', 'mcp'] };

export const CLIENTS: readonly Client[] = [
  {
    id: 'claude',
    name: 'Claude',
    logo: 'Claude',
    configs: { remote: { code: MCP_URL, file: 'Settings, Connectors, Add custom connector', source: CLAUDE_DOC } },
    action: { label: 'add to Claude', href: claudeConnectorLink() }
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    logo: 'Claude',
    configs: {
      remote: { code: CLAUDE_CODE_COMMAND, file: 'terminal', source: CONNECT_DOC },
      local: { code: 'claude mcp add feega -- npx -y feega mcp', file: 'terminal', source: CONNECT_DOC }
    }
  },
  {
    id: 'cursor',
    name: 'Cursor',
    logo: 'Cursor',
    configs: {
      remote: { code: json({ mcpServers: { feega: { url: MCP_URL } } }), file: '.cursor/mcp.json', source: integration('cursor-plugin') },
      local: { code: json({ mcpServers: { feega: LOCAL_COMMAND } }), file: '.cursor/mcp.json', source: CONNECT_DOC }
    }
  },
  {
    id: 'codex',
    name: 'Codex',
    logo: 'Codex',
    configs: {
      remote: { code: `[mcp_servers.feega]\nurl = "${MCP_URL}"`, file: '~/.codex/config.toml', source: integration('codex-plugin') },
      local: { code: '[mcp_servers.feega]\ncommand = "npx"\nargs = ["-y", "feega", "mcp"]', file: '~/.codex/config.toml', source: CONNECT_DOC }
    }
  },
  {
    id: 'goose',
    name: 'Goose',
    logo: 'Goose',
    configs: {
      remote: {
        code: 'goose://extension?url=https%3A%2F%2Foh.feega.app%2Fmcp&type=streamable_http&id=feega&name=Feega&description=Design%20in%20your%20codebase&timeout=300',
        file: 'open the link',
        source: integration('goose')
      }
    }
  },
  {
    id: 'zed',
    name: 'Zed',
    logo: 'Zed',
    configs: {
      remote: { code: json({ context_servers: { feega: { url: MCP_URL } } }), file: 'settings.json', source: integration('zed') },
      local: { code: json({ context_servers: { feega: LOCAL_COMMAND } }), file: 'settings.json', source: integration('zed') }
    }
  },
  {
    id: 'warp',
    name: 'Warp',
    logo: 'Warp',
    configs: { remote: { code: json({ mcpServers: { feega: { url: MCP_URL } } }), file: '~/.warp/.mcp.json', source: integration('warp') } }
  },
  {
    id: 'other',
    name: 'Any client',
    configs: { remote: { code: MCP_CLIENT_CONFIG, file: 'your client MCP config', source: CONNECT_DOC } }
  }
];

export const MCP_FLOAT_LABEL = 'Logos of the AI clients that work with the Feega MCP server';

export type ClientFloater = Floater & { readonly source: string };

export const MCP_FLOATERS: readonly ClientFloater[] = [
  { name: 'Claude', logo: 'Claude', x: 50, y: 44, size: 92, depth: 0, source: CLAUDE_DOC },
  { name: 'Cursor', logo: 'Cursor', x: 24, y: 28, size: 66, depth: 0.2, source: integration('cursor-plugin') },
  { name: 'Codex', logo: 'Codex', x: 77, y: 26, size: 66, depth: 0.2, source: integration('codex-plugin') },
  { name: 'GitHub Copilot', logo: 'Copilot', x: 10, y: 56, size: 50, depth: 0.6, source: integration('github-copilot') },
  { name: 'Goose', logo: 'Goose', x: 36, y: 76, size: 56, depth: 0.5, source: integration('goose') },
  { name: 'Zed', logo: 'Zed', x: 63, y: 78, size: 48, depth: 0.7, source: integration('zed') },
  { name: 'Warp', logo: 'Warp', x: 90, y: 62, size: 52, depth: 0.6, source: integration('warp') },
  { name: 'Kiro', logo: 'Kiro', x: 87, y: 86, size: 42, depth: 0.9, source: integration('kiro') },
  { name: 'Antigravity', logo: 'Antigravity', x: 13, y: 86, size: 42, depth: 0.9, source: integration('antigravity') }
];

export const AGENT_PROMPT_HEADING = 'or let your agent do it';

export const AGENT_PROMPT_TEXT = 'Paste this into any agent. It reads the page and picks the step for the client it runs.';

export type Tool = { readonly name: string; readonly what: string; readonly source: string };

const TOOLS_SOURCE = 'src/lib/server/mcp/tools.ts';
const AGENT_TOOLS_SOURCE = 'src/lib/server/mcp/agent-tools.ts';
const LOCAL = 'npx/src/mcp';

export const REMOTE_HEADING = 'what the remote server can do';

export const REMOTE_TOOLS: readonly Tool[] = [
  { name: 'list_projects', what: 'Lists the projects of your teams, with repo, branch and last edit.', source: TOOLS_SOURCE },
  { name: 'project_activity', what: 'Shows who is working on a project now, and who edited it last.', source: TOOLS_SOURCE },
  { name: 'open_project', what: 'Returns the link that opens a project in Feega Cloud.', source: TOOLS_SOURCE },
  { name: 'read_file', what: 'Reads a file from the open session, or from the repo on its branch.', source: TOOLS_SOURCE },
  { name: 'edit_file', what: 'Writes a file in the open session live, or commits to the branch.', source: TOOLS_SOURCE },
  { name: 'selection', what: 'The selected element in an open session: file, line and styles.', source: TOOLS_SOURCE },
  { name: 'changes', what: 'The edits made in an open session, as in the Changes list.', source: TOOLS_SOURCE },
  { name: 'screenshot', what: 'A screenshot of the preview of an open session.', source: TOOLS_SOURCE },
  { name: 'find_app_tools', what: 'Searches the tools of the apps your team connected.', source: 'src/lib/server/mcp/app-tools.ts' },
  { name: 'run_app_tool', what: 'Runs one of those tools as your team and returns its data.', source: 'src/lib/server/mcp/app-tools.ts' },
  { name: 'feega_open', what: 'Wakes the sandbox of a Cloud project and waits for it.', source: AGENT_TOOLS_SOURCE },
  { name: 'feega_list_files', what: 'Lists the files as they are in the editor now.', source: AGENT_TOOLS_SOURCE },
  { name: 'feega_edit_file', what: 'Edits a file through the editor, with an undo step.', source: AGENT_TOOLS_SOURCE },
  { name: 'feega_routes', what: 'The pages of the app with their params.', source: AGENT_TOOLS_SOURCE },
  { name: 'feega_screenshot', what: 'A screenshot of any page, mobile or desktop, from the sandbox.', source: AGENT_TOOLS_SOURCE },
  { name: 'feega_say', what: 'Shows you a message in the editor.', source: AGENT_TOOLS_SOURCE }
];

export const LOCAL_HEADING = 'what the local server adds';

export const LOCAL_LEAD = 'It needs no sign-in. Open Feega in the project first, with npx feega or the VS Code panel.';

export const LOCAL_TOOLS: readonly Tool[] = [
  { name: 'feega_selection', what: 'The selected element: file, line, selector, component and view.', source: `${LOCAL}/local-tools.ts` },
  { name: 'feega_screenshot', what: 'A screenshot of the tab you are looking at, cropped to the selection if you ask.', source: `${LOCAL}/local-tools.ts` },
  { name: 'feega_context', what: 'The block the Agents chat attaches: selection, page, width, breakpoint and theme.', source: `${LOCAL}/local-tools.ts` },
  { name: 'feega_changes', what: 'The visual edits of this session, with the files each one touched.', source: `${LOCAL}/local-tools.ts` },
  { name: 'feega_where', what: 'The mode you are in and what it has open.', source: `${LOCAL}/local-tools.ts` },
  { name: 'feega_look', what: 'The page on desktop, tablet or phone.', source: `${LOCAL}/loop-tools.ts` },
  { name: 'feega_check', what: 'Finds the problems of a page.', source: `${LOCAL}/loop-tools.ts` },
  { name: 'feega_compare', what: 'Compares a variant with the base.', source: `${LOCAL}/loop-tools.ts` },
  { name: 'feega_design_brief', what: 'Reads the design tokens of the project.', source: `${LOCAL}/loop-tools.ts` },
  { name: 'feega_session_apply', what: 'Applies the session as one commit on your branch.', source: `${LOCAL}/edit-tools.ts` },
  { name: 'feega_edit_open_pr', what: 'Pushes the worktree and opens a pull request.', source: `${LOCAL}/edit-tools.ts` },
  { name: 'feega_review_link', what: 'A link that opens the change in Feega Cloud on any device.', source: `${LOCAL}/local-tools.ts` },
  { name: 'feega_team', what: 'Lists the agents of the project.', source: `${LOCAL}/team-tools.ts` },
  { name: 'feega_message_agent', what: 'Messages one of them.', source: `${LOCAL}/team-tools.ts` }
];

export const CONTROL_HEADING = 'you stay in control';

export type Control = { readonly title: string; readonly body: string } & Sourced;

export const CONTROLS: readonly Control[] = [
  {
    title: 'sign in, no token',
    body: 'The remote server signs you in through OAuth in the browser. Revoke it any time under Connected apps in your profile.',
    source: CLAUDE_DOC,
    needle: 'Connected apps'
  },
  {
    title: 'every edit has an undo',
    body: 'When your agent writes in your session, the editor says so with an Undo button, and the edit stays in the Changes list. Your own later changes win.',
    source: CLAUDE_DOC,
    needle: 'your change wins'
  },
  {
    title: 'a pause button',
    body: 'Pause agent in a Cloud project refuses everything the agent asks until you resume.',
    source: CLAUDE_DOC,
    needle: 'Pause agent'
  },
  {
    title: 'protected files',
    body: 'Environment files, keys and git internals are never read or written. Files that run code, such as package.json, are readable but not writable.',
    source: CLAUDE_DOC,
    needle: 'Protected files'
  },
  {
    title: 'local stays local',
    body: 'The local server listens on 127.0.0.1 only. Each editor writes a random token your user alone can read, and requests without it are refused.',
    source: CONNECT_DOC,
    needle: '127.0.0.1'
  }
];

export const MCP_STEPS = [
  { title: 'pick your client', body: 'Choose the agent you use. Each one has the exact command or config.' },
  { title: 'sign in once', body: 'The first time it uses Feega, the browser opens and you press allow.' },
  { title: 'ask in plain words', body: 'List my projects. Read this file and make the heading larger. What do I have selected?' }
] as const;

export const MCP_FAQ: readonly Question[] = [
  {
    q: 'What is MCP?',
    a: 'The Model Context Protocol lets an AI agent call tools in another app. Feega runs an MCP server so your agent can read your selection, look at your page and edit your files.'
  },
  {
    q: 'What is the difference between the remote and the local server?',
    a: 'The remote one runs at oh.feega.app, signs you in, and works from the Claude apps too, including your phone. The local one runs on your machine with npx feega mcp and reads the element you selected, with no sign-in.'
  },
  {
    q: 'Which tools does my agent see?',
    a: 'It depends on the server. The remote one lists projects, reads and edits files and runs app tools. The local one reads your selection and your edits and lets the agent look at the page.'
  },
  {
    q: 'Can my agent change my live site?',
    a: 'It can write a file in your open session, or commit to the project branch when no session is open. A protected branch refuses the commit, and your normal deploy decides what goes live.'
  },
  {
    q: 'Does it cost anything?',
    a: 'Feega charges nothing for the AI. Your agent runs on your own plan, and the sandbox hours of a Cloud project follow your Feega plan.'
  },
  {
    q: 'Can I use it from my phone?',
    a: 'Yes. Add Feega as a custom connector in Claude and it works in every Claude app you are signed in to, including mobile, without your computer being on.'
  }
];

export const MCP_CTA = {
  heading: 'connect your agent',
  text: 'Add the server, sign in once, and your agent can work on your Feega projects.'
} as const;
