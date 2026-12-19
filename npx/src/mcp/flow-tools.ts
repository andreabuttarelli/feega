import { z } from 'zod';
import { AgentProblemKind, FlowAudience, StepKind } from '../../../inspect/src/host/flow-record';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

export const FLOW_INSTRUCTIONS = 'Create and update Flows only with feega_flow_save, never by writing .feega/flows files by hand. Feega replays the flow in the running app and takes the picture of every step, so every step must be capturable: a url that loads, and for click, submit, input and open the label of an element that is on that page. A flow with a step that cannot be captured is rejected with the step to fix.';

const STEP = z.object({
  url: z.string().describe('Route the step starts on, such as /pricing'),
  kind: z.nativeEnum(StepKind).describe('click, submit, input, open or navigate'),
  label: z.string().describe("What the step does, such as Click 'Sign up'. For click, submit, input and open the quoted text is the element Feega looks for."),
  src: z.string().nullable().optional().describe('Source file and line of the element, when known'),
  value: z.string().optional().describe('Text typed, for input steps'),
  name: z.string().optional().describe('Field name, for input steps'),
  nth: z.number().optional().describe('Which match, when several elements share the label')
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
