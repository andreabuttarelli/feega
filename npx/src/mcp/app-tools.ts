import { z } from 'zod';
import type { AppToolsApi } from '../../../inspect/src/host/apps-host';
import type { Tool } from './tools';

const NO_APPS = 'No app is connected to this team yet. Connect apps from Connectors in the Feega editor.';

export function appTools(api: AppToolsApi): Record<string, Tool> {
  return {
    feega_find_app_tools: {
      description: 'Search the tools of the apps your team connected in Feega (Google Analytics, PostHog, Notion, Slack, Linear, Figma, GitHub and more). Returns each tool\'s slug, description and input schema, to call with feega_run_app_tool. Needs sign-in to Feega.',
      input: { query: z.string().describe('What you want to do, e.g. "pageviews last 7 days"') },
      run: async ({ query }: { query: string }) => {
        const tools = await api.findTools(query);

        return tools.length ? { tools } : { tools, note: NO_APPS };
      }
    },
    feega_run_app_tool: {
      description: 'Run a tool found with feega_find_app_tools as your team, and return its data. Needs sign-in to Feega.',
      input: { tool: z.string().describe('Tool slug from feega_find_app_tools'), arguments: z.record(z.string(), z.unknown()).describe('Arguments matching the tool input schema') },
      run: async ({ tool, arguments: args }: { tool: string; arguments: Record<string, unknown> }) => ({ data: await api.runTool(tool, args) })
    }
  };
}
