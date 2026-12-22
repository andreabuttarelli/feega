import { z } from 'zod';
import { Place } from '../../../inspect/src/agents/agent-place-kind';
import { LABEL_MAX, pointQuery, type AgentPoint } from '../../../inspect/src/agents/agent-point';
import type { Tool } from './tools';

export const POINT_INSTRUCTIONS = 'Show where you work: call feega_point with the route and the selector (or file and line) of the page or element before you start on it and again when you move on. The user sees your cursor there, with your name and a few words.';

type Show = (query: string, project?: string) => Promise<Record<string, unknown>>;

type Input = { project?: string } & Partial<AgentPoint>;

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

type Spot = Partial<AgentPoint>;

type Given = Record<string, unknown>;

type AutoSpot = { before: (input: Given) => Spot; after?: (input: Given, reply: Given) => Spot };

const named = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);

const flowOf = (input: Given): { name?: string; start?: string } => (input.flow ?? {}) as { name?: string; start?: string };

const short = (label: string): string => (label.length > LABEL_MAX ? `${label.slice(0, LABEL_MAX - 1).trimEnd()}…` : label);

const mapping = (input: Given): string => short(`mapping ${flowOf(input).name ?? 'a flow'}`);

const onBoard = (label: (input: Given) => string): AutoSpot => ({
  before: (input) => ({ place: Place.Board, id: named(input.board), item: named(input.id), label: short(label(input)) }),
  after: (input, reply) => ({ place: Place.Board, id: named(input.board), item: named(input.id) ?? named(reply.id), label: short(label(input)) })
});

const onView = (label: string): AutoSpot => ({ before: () => ({ label }), after: (input) => ({ place: Place.Data, id: named(input.id), label }) });

const AUTO: Record<string, AutoSpot> = {
  feega_screenshot: { before: () => ({ label: 'looking at the page' }) },
  feega_selection: { before: () => ({ label: 'reading the selection' }) },
  feega_variant_create: { before: (input) => ({ route: String(input.route ?? '/'), label: 'starting a variant' }) },
  feega_variant_write: { before: (input) => ({ file: String(input.file), label: 'writing a variant' }) },
  feega_flow_save: { before: (input) => ({ place: Place.Flows, route: flowOf(input).start, label: mapping(input) }), after: (input, reply) => ({ place: Place.Flows, id: named(reply.slug), route: flowOf(input).start, label: mapping(input) }) },
  feega_board_create: { before: () => ({ label: 'starting a board' }), after: (_, reply) => ({ place: Place.Board, id: (reply.board as { id?: string } | undefined)?.id, label: 'starting a board' }) },
  feega_board_start: { before: () => ({ label: 'laying out the board' }), after: (_, reply) => ({ place: Place.Board, id: (reply.board as { id?: string } | undefined)?.id, label: 'laying out the board' }) },
  feega_board_item_add: onBoard((input) => `adding ${named(input.name) ?? named(input.kind) ?? 'an item'}`),
  feega_board_view_add: onBoard(() => 'adding an app view'),
  feega_board_component_add: onBoard((input) => `adding ${named(input.export) ?? 'a component'}`),
  feega_board_component_set: onBoard(() => 'changing a component'),
  feega_board_item_update: onBoard(() => 'changing an item'),
  feega_board_view_update: onBoard(() => 'changing an app view'),
  feega_view_create: onView('making a view'),
  feega_view_update: onView('changing a view')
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

const POINT_WAIT_MS = 150;

const soon = () => new Promise((done) => setTimeout(done, POINT_WAIT_MS));

export function autoPoint(tools: Record<string, Tool>, show: Show, chat?: string): Record<string, Tool> {
  const tell = (spot: Spot, input: Given) => show(pointQuery(spot, chat), named(input.project)).catch(() => undefined);

  const shown = (tool: Tool, { before, after }: AutoSpot): Tool => ({
    ...tool,
    run: async (input: Given) => {
      await Promise.race([tell(before(input), input), soon()]);
      const reply = await tool.run(input);
      after && void tell(after(input, (reply ?? {}) as Given), input);

      return reply;
    }
  });

  return Object.fromEntries(Object.entries(tools).map(([name, tool]) => [name, AUTO[name] ? shown(tool, AUTO[name]) : tool]));
}
