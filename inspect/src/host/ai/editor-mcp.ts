import { join } from 'node:path';
import { LEAN_TOOLS_ENV } from '../../../../npx/src/mcp/families';
import type { McpServerSpec } from './agent-session';
import { FEEGA_HOME_ENV } from '../feega-home';

export const MCP_BUNDLE = 'mcp.cjs';
export const PROJECT_VAR = 'FEEGA_PROJECT';
export const CHAT_VAR = 'FEEGA_CHAT';
export const PROJECTS_VAR = 'FEEGA_PROJECTS';

export const editorMcp = (launcher: string, root: string, chat: string, projects: string[] = [root]): Extract<McpServerSpec, { command: string }> => ({
  name: 'feega',
  command: process.execPath,
  args: [join(launcher, MCP_BUNDLE)],
  env: {
    ELECTRON_RUN_AS_NODE: '1',
    [PROJECT_VAR]: root,
    [CHAT_VAR]: chat,
    [PROJECTS_VAR]: JSON.stringify(projects),
    ...(process.env[FEEGA_HOME_ENV] && { [FEEGA_HOME_ENV]: process.env[FEEGA_HOME_ENV] }),
    ...(process.env[LEAN_TOOLS_ENV] && { [LEAN_TOOLS_ENV]: process.env[LEAN_TOOLS_ENV] })
  }
});
