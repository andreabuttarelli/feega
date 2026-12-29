import { z } from 'zod';
import { AgentProblemKind, FlowAudience, StepKind } from '../../../inspect/src/host/flow-record';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

export const FLOW_INSTRUCTIONS = 'Create and update Flows only with feega_flow_save, never by writing .feega/flows files by hand. Feega replays UI steps in the running app and takes the picture of every step that has a UI, so every UI step must be capturable: a url that loads, and for click, submit, input and open the label of an element that is on that page. Headless tool (MCP) and api steps do not require a url or picture and may include endpoint and detail. A flow with a UI step that cannot be captured is rejected with the step to fix. Every click is a step, in order, including the ones that open a menu, dropdown, tab, panel or dialog and the choice made inside it. Save each flow as soon as it is ready instead of at the end, and save it again with each step you add so the map fills in as you go. A submit step really sends the form in the running app, every time Feega replays the flow. If the person does not want forms sent, save that with feega_memory_remember in the shared memory, end every new flow before its submit, and save the existing flows again without that step.';

const STEP = z.object({
  url: z.string().optional().describe('Route the step starts on, such as /pricing (optional for tool and api steps)'),
  kind: z.nativeEnum(StepKind).describe('click, submit, input, open, navigate, tool or api'),
  label: z.string().describe("What the step does, such as Click 'Sign up'. For click, submit, input and open the quoted text is the element Feega looks for."),
  src: z.string().nullable().optional().describe('Source file and line of the element, when known'),
  value: z.string().optional().describe('Text typed, for input steps'),
  name: z.string().optional().describe('Field name, for input steps'),
  nth: z.number().optional().describe('Which match, when several elements share the label'),
  endpoint: z.string().optional().describe('MCP tool name or HTTP endpoint, such as feega_flow_save or POST /api/items'),
  detail: z.string().optional().describe('Plain text explaining what a headless tool or api step does')
});

const FINDING = z.object({
  step: z.number().int().min(0).describe('Step index the finding applies to'),
  kind: z.nativeEnum(AgentProblemKind).describe('Problem kind'),
  message: z.string().describe('What made the step fail or stay ambiguous for an agent'),
  suggestion: z.string().optional().describe('Suggested fix'),
  selector: z.string().optional().describe('Selector involved, when known'),
  route: z.string().optional().describe('Route where the problem happened, when known')
});

const FLOW = z.object({
  name: z.string().describe('Name of the flow, such as Sign up'),
  start: z.string().describe('Route the flow opens on, such as /'),
  steps: z.array(STEP).describe('The steps in order'),
  viewport: z.object({ w: z.number(), h: z.number() }).optional().describe('Window size, default 1280 by 800'),
  audience: z.nativeEnum(FlowAudience).optional().describe('Whether the flow targets human or agent'),
  findings: z.array(FINDING).optional().describe('Problems an agent encountered while running the flow')
});

export function flowTools(ask: Ask): Record<string, Tool> {
  return {
    feega_flow_save: {
      description: `Create or update a Flow in the running Feega editor and capture the picture of every step. ${FLOW_INSTRUCTIONS} Saving a flow with an existing name replaces it. Returns once every step has its picture. Needs Feega open in this project, with the app running; no sign-in.`,
      input: { flow: FLOW, project: PROJECT },
      run: async ({ flow, project }: { flow: unknown; project?: string }) => {
        const reply = await ask('/flow/save', project, flow);
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return reply;
      }
    }
  };
}
