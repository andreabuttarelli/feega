import { ActionClass, classOf, feegaToolOf, type ToolFacts } from './action-class';

export const SETUP_FOLDERS = ['.feega/flows', '.feega/boards', '.feega/views'];

export const CONFINED_REASON = 'Left alone: during the setup the agent writes only flows, boards and views.';

const FEEGA_WRITERS = ['variant', 'prototype', 'props', 'tokens', 'edit', 'session', 'deploy', 'delegate', 'worktree', 'plugin', 'app_tools', 'team', 'swarm', 'routines', 'nav', 'telegram'];

export const DENIED_TOOLS = ['Edit', 'MultiEdit', 'Write', 'Bash', 'BashOutput', 'KillShell', 'Monitor', 'Task', 'Agent', 'NotebookEdit', 'WebFetch', 'WebSearch', ...FEEGA_WRITERS.map((name) => `mcp__feega__feega_${name}`)];

const SETUP_TOOLS = new Set(['feega_flow_save', 'feega_boards', 'feega_view']);

const OPEN_CLASSES = new Set([ActionClass.Show, ActionClass.Read]);

const WRITING_KINDS = new Set(['edit', 'delete', 'move']);

const MCP_KIND = 'other';

function named(path: string): boolean {
  const clean = path.replace(/\\/g, '/');
  if (clean.split('/').includes('..')) {
    return false;
  }

  return SETUP_FOLDERS.some((folder) => clean.startsWith(`${folder}/`) || clean.includes(`/${folder}/`));
}

export function allowedInSetup(tool: ToolFacts): boolean {
  if (WRITING_KINDS.has(tool.kind)) {
    return Boolean(tool.paths?.length) && tool.paths!.every(named);
  }

  return OPEN_CLASSES.has(classOf(tool)) || (tool.kind === MCP_KIND && SETUP_TOOLS.has(feegaToolOf(tool.title) ?? ''));
}
