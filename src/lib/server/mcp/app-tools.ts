import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { json, mustEdit, projectField, projectOf, text, type Tool } from './tool-kit';

const READS_APPS: ToolAnnotations = { readOnlyHint: true, idempotentHint: true, openWorldHint: true };
const WRITES_APPS: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true };

const NO_APPS = 'No app is connected to this team yet. A team owner can connect apps (Figma, analytics, Search Console) at https://oh.feega.app/app/settings.';

export const APP_TOOLS: Tool[] = [
  {
    name: 'find_app_tools',
    title: 'Find tools of connected apps',
    hints: READS_APPS,
    description: "Search the tools of the apps the project's team connected (analytics, Search Console, Figma and more). Returns each tool's slug, description and input schema, to call with run_app_tool.",
    input: { project: projectField, query: z.string().describe('What you want to do, e.g. "pageviews last 7 days"') },
    run: async (ports, caller, { project, query }) => {
      const found = await projectOf(ports, caller, project);
      const tools = await ports.apps.search(found.orgId, query);

      return tools.length ? json(tools) : text(NO_APPS);
    }
  },
  {
    name: 'run_app_tool',
    title: 'Run a tool of a connected app',
    hints: WRITES_APPS,
    description: 'Run a tool found with find_app_tools, as the project team, and return its data.',
    input: { project: projectField, tool: z.string().describe('Tool slug from find_app_tools'), arguments: z.record(z.string(), z.unknown()).describe('Arguments matching the tool input schema') },
    run: async (ports, caller, { project, tool, arguments: args }) => {
      const found = await projectOf(ports, caller, project);
      mustEdit(caller, found);

      return json(await ports.apps.run(found.orgId, tool, args));
    }
  }
];
