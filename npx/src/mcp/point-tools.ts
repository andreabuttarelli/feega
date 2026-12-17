import { z } from 'zod';
import { LABEL_MAX, pointQuery, type AgentPoint } from '../../../inspect/src/agents/agent-point';
import type { Tool } from './tools';

export const POINT_INSTRUCTIONS = 'Show where you work: call feega_point with the route and the selector (or file and line) of the page or element before you start on it and again when you move on. The user sees your cursor there, with your name and a few words.';

type Show = (query: string, project?: string) => Promise<Record<string, unknown>>;

type Input = { project?: string } & Partial<AgentPoint>;

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

const AUTO: Record<string, (input: Record<string, unknown>) => Partial<AgentPoint>> = {
  feega_screenshot: () => ({ label: 'looking at the page' }),
  feega_selection: () => ({ label: 'reading the selection' }),
  feega_variant_create: (input) => ({ route: String(input.route ?? '/'), label: 'starting a variant' }),
  feega_variant_write: (input) => ({ file: String(input.file), label: 'writing a variant' })
};

export function pointTools(show: Show, chat?: string): Record<string, Tool> {
  return {
    feega_point: {
      description: 'Show your cursor in the Feega editor on the page or element you work on: your avatar and a few words move there, on the Flows canvas and in the Design view, without moving the user camera. Call it before you start on a page or element and again when you move on. Give the route; add a selector, or the source file and line, to land on an element.',
      input: {
        project: PROJECT,
        agent: z.string().optional().describe('Your name; defaults to the agent of this chat'),
        route: z.string().optional().describe('Route of the page, such as /pricing'),
        selector: z.string().optional().describe('CSS selector of the element'),
        file: z.string().optional().describe('Project-relative source file of the element'),
        line: z.number().int().optional().describe('Line in the source file'),
        label: z.string().max(LABEL_MAX).optional().describe('What you do there, a few words')
      },
      run: async ({ project, ...point }: Input) => {
        const reply = await show(pointQuery(point, chat), project);
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return { ok: true };
      }
    }
  };
}

export function autoPoint(tools: Record<string, Tool>, show: Show, chat?: string): Record<string, Tool> {
  return Object.fromEntries(
    Object.entries(tools).map(([name, tool]) => {
      const spot = AUTO[name];

      return [
        name,
        spot
          ? {
              ...tool,
              run: async (input: Record<string, unknown>) => {
                await show(pointQuery(spot(input), chat), input.project as string | undefined).catch(() => undefined);

                return tool.run(input);
              }
            }
          : tool
      ];
    })
  );
}
