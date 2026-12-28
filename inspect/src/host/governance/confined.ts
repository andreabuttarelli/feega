import { LeanTool } from '../../../../npx/src/mcp/families';
import { ActionClass, classOf, classesOf, feegaToolOf, leanActionsOf, leanEntryOf, leanToolOf, type ToolFacts } from './action-class';

export const SETUP_FOLDERS = ['.feega/flows', '.feega/boards', '.feega/views'];

export const CONFINED_REASON = 'Left alone: during the setup the agent writes only flows, boards and views.';

const FEEGA_WRITERS = ['variant', 'prototype', 'props', 'tokens', 'edit', 'session', 'deploy', 'delegate', 'worktree', 'plugin', 'app_tools', 'team', 'swarm', 'routines', 'nav', 'telegram', 'delete', 'helpers', 'outward', 'remember'];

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

function leanAllowed(lean: LeanTool, tool: ToolFacts): boolean {
  if (lean === LeanTool.Help || lean === LeanTool.Ui) {
    return true;
  }
  if (lean === LeanTool.Read) {
    return classesOf(tool).every((each) => OPEN_CLASSES.has(each));
  }
  if (lean !== LeanTool.Write) {
    return false;
  }
  const actions = leanActionsOf(tool);

  return actions.length > 0 && actions.every((action) => {
    const entry = leanEntryOf(action);

    return entry !== undefined && entry.lean === LeanTool.Write && SETUP_TOOLS.has(entry.family);
  });
}

export function allowedInSetup(tool: ToolFacts): boolean {
  if (WRITING_KINDS.has(tool.kind)) {
    return Boolean(tool.paths?.length) && tool.paths!.every(named);
  }
  const lean = tool.kind === MCP_KIND ? leanToolOf(tool.title) : undefined;
  if (lean) {
    return leanAllowed(lean, tool);
  }

  return OPEN_CLASSES.has(classOf(tool)) || (tool.kind === MCP_KIND && SETUP_TOOLS.has(feegaToolOf(tool.title) ?? ''));
}
