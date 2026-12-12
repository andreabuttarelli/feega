import { z } from 'zod';
import { ActionKind } from '../../../inspect/src/swarm/types';
import { Next } from '../../../inspect/src/swarm/mailbox';
import { Severity } from '../../../inspect/src/webview/swarm-scenario';
import { Picture, type Tool } from './tools';

export const SWARM_INSTRUCTIONS = [
  'Test with agents: Feega runs a swarm of personas on the real pages of this project, and you are the brain of each one.',
  'Loop until feega_swarm_next says finished: call feega_swarm_next, read the persona, the goal, the screenshot and the elements, decide ONE action as that persona, send it with feega_swarm_act, then call feega_swarm_next again.',
  'Behave like the persona, not like a tester who knows the site. Use only what is on the screen. Click by ref, never by guessing a selector.',
  'Where the persona struggles (unclear label, small target, error, dead end), leave a note with kind note and a severity, then still send your real action for that turn.',
  'Stop a persona with kind done (success true or false, and a summary) when the goal is reached, or when it is clearly stuck, or when stepsLeft reaches 0.',
  'Use test data only. Never type a real email, password, name or card number. Use test@example.com and obvious fake values.',
  'go only works inside this project. Do not try other sites.'
].join('\n');

const NO_RUN = 'No swarm test is running. Ask the user to click Test with agents in the Pages view of Feega.';
const WAITING = 'No persona needs a decision right now. Call feega_swarm_next again.';
const PNG_PREFIX = /^data:image\/png;base64,/;
const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

type Ask = (path: string, project?: string) => Promise<Record<string, unknown>>;

type ActInput = { project?: string; persona: string; kind: ActionKind; ref?: string; text?: string; dy?: number; url?: string; severity?: Severity; success?: boolean; summary?: string };

const turnView = ({ screenshot: _screenshot, ...turn }: Record<string, unknown>) => JSON.stringify(turn);

export function swarmTools(ask: Ask): Record<string, Tool> {
  return {
    feega_swarm_next: {
      description: `The next persona turn that needs your decision in the running Test with agents swarm. Returns the persona (name, goal, device), the step, a screenshot of its card and the actionable elements of the page (links, buttons, inputs, each with ref, text, role and rect) plus the url. Personas run at the same time and turns come round robin. Answer each with feega_swarm_act.\n${SWARM_INSTRUCTIONS}`,
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const reply = await ask('/swarm/next', project);
        if (reply.kind === Next.NoRun) {
          return { state: Next.NoRun, note: NO_RUN };
        }
        if (reply.kind === Next.Finished) {
          return { state: Next.Finished, results: reply.results };
        }
        if (reply.kind !== Next.Turn) {
          return { state: Next.Waiting, note: WAITING };
        }
        const turn = reply.turn as Record<string, unknown>;
        const png = typeof turn.screenshot === 'string' ? turn.screenshot.replace(PNG_PREFIX, '') : null;

        return png ? new Picture(png, turnView(turn)) : { ...turn, screenshot: null };
      }
    },
    feega_swarm_act: {
      description: 'Send the action of a persona for the turn you got from feega_swarm_next. kind is click (ref), type (ref, text: test data only), scroll (dy pixels), go (url inside the project), note (text, severity friction or blocker: leave it where the persona struggles, then still send a real action) or done (success, summary). The cursor of the persona moves to the element on the real card and acts; the outcome shows in the next turn.',
      input: {
        project: PROJECT,
        persona: z.string().describe('Persona id from the turn'),
        kind: z.nativeEnum(ActionKind),
        ref: z.string().optional().describe('Element ref for click and type'),
        text: z.string().optional().describe('Text to type, or the note text'),
        dy: z.number().optional().describe('Pixels to scroll, positive is down'),
        url: z.string().optional().describe('Address for go'),
        severity: z.nativeEnum(Severity).optional().describe('For note: friction or blocker'),
        success: z.boolean().optional().describe('For done: whether the goal was reached'),
        summary: z.string().optional().describe('For done: one line of what happened')
      },
      run: async ({ project, persona, ...action }: ActInput) => {
        const reply = await ask(`/swarm/act?persona=${encodeURIComponent(persona)}&action=${encodeURIComponent(JSON.stringify(action))}`, project);
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return { ok: true, note: 'Sent. Call feega_swarm_next for the next turn.' };
      }
    }
  };
}
