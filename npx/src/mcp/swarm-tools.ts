import { z } from 'zod';
import { ActionKind } from '../../../inspect/src/swarm/types';
import { Next } from '../../../inspect/src/swarm/mailbox';
import { Severity } from '../../../inspect/src/webview/swarm-scenario';
import { personasStore } from '../../../inspect/src/host/personas-store';
import { specOf } from '../../../inspect/src/personas/mapping';
import { Picture, type Tool } from './tools';

export const SWARM_INSTRUCTIONS = [
  'Test with agents: Feega runs a swarm of personas on the real pages of this project, and you are the brain of each one.',
  'Loop until feega_swarm_next says finished: call feega_swarm_next, read the persona, the goal, the screenshot and the elements, decide ONE action as that persona, send it with feega_swarm_act, then call feega_swarm_next again.',
  'Behave like the persona, not like a tester who knows the site. Use only what is on the screen. Click by ref, never by guessing a selector.',
  'Where the persona struggles (unclear label, small target, error, dead end), leave a note with kind note and a severity, then still send your real action for that turn.',
  'Stop a persona with kind done (success true or false, and a summary) when the goal is reached, or when it is clearly stuck, or when stepsLeft reaches 0.',
  'Use test data only. Never type a real email, password, name or card number. Use test@example.com and obvious fake values.',
  'go only works inside this project. Do not try other sites.',
  'After each step, update the persona mood honestly with the mood field of feega_swarm_act: small changes, at most 20 per meter, for patience, satisfaction, frustration and confusion, with a short reason. The turn shows the current mood. A persona whose patience reaches 0 or frustration reaches 100 gives up, and the next turn says abandoned: then send done with the verdict.',
  'When a persona is done or has given up, send done with a verdict answered as that persona, honestly, grounded in what it actually saw on the screen. Do not invent features or prices.'
].join('\n');

const NO_RUN = 'No swarm test is running. Ask the user to click Test with agents in the Pages view of Feega.';
const WAITING = 'No persona needs a decision right now. Call feega_swarm_next again.';
const PNG_PREFIX = /^data:image\/png;base64,/;
const METER = z.number().optional();
const DEVICES = ['desktop', 'phone'] as const;
const PILOTS = ['agent', 'demo'] as const;
const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

type Ask = (path: string, project?: string) => Promise<Record<string, unknown>>;

type ActInput = { mood?: Record<string, unknown>; verdict?: Record<string, unknown>; project?: string; persona: string; kind: ActionKind; ref?: string; text?: string; dy?: number; url?: string; severity?: Severity; success?: boolean; summary?: string };

const turnView = ({ screenshot: _screenshot, ...turn }: Record<string, unknown>) => JSON.stringify(turn);

const MAX_RUN = 6;
const NO_GOALS = 'Give at least one goal in personas, or the slugs of saved personas.';

async function savedSpecs(root: string, slugs: string[]): Promise<Record<string, unknown>[]> {
  const known = await personasStore(root).list();
  const missing = slugs.filter((slug) => !known.some((persona) => persona.slug === slug));
  if (missing.length > 0) {
    throw new Error(`No persona ${missing.join(', ')}. Saved personas: ${known.map((persona) => persona.slug).join(', ') || 'none'}.`);
  }

  return slugs.map((slug) => specOf(known.find((persona) => persona.slug === slug)!));
}

export function swarmTools(ask: Ask, cwd: string = process.cwd()): Record<string, Tool> {
  return {
    feega_swarm_start: {
      description: 'Start a Test with agents run in the running Feega editor, like clicking Start test in the Agents tab. Pass slugs of saved personas (see feega_personas_write) to play them with their own profile. Each persona has a goal and optionally a name, a device (desktop or phone) and a start route inside the project. Up to six run at the same time. With pilot agent (default) you play them: loop feega_swarm_next and feega_swarm_act. With pilot demo a built-in pilot plays them. Needs Flows open in the editor.',
      input: {
        project: PROJECT,
        personas: z.array(z.object({ goal: z.string().describe('What this person wants to do'), name: z.string().optional(), device: z.enum(DEVICES).optional(), start: z.string().optional().describe('Route to start on, such as /pricing') })).max(MAX_RUN).optional(),
        slugs: z.array(z.string()).max(MAX_RUN).optional().describe('Slugs of saved personas from .feega/personas: they play with their own goal, device, patience and brief'),
        pilot: z.enum(PILOTS).optional()
      },
      run: async ({ project, personas = [], slugs = [], pilot }: { project?: string; personas?: Record<string, unknown>[]; slugs?: string[]; pilot?: string }) => {
        const all = [...(await savedSpecs(project ?? cwd, slugs)), ...personas].slice(0, MAX_RUN);
        if (all.length === 0) {
          throw new Error(NO_GOALS);
        }
        const reply = await ask(`/swarm/start?pilot=${pilot ?? 'agent'}&personas=${encodeURIComponent(JSON.stringify(all))}`, project);
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return { ok: true, note: 'Started. Call feega_swarm_next for the first turn.' };
      }
    },
    feega_swarm_stop: {
      description: 'Stop the running Test with agents run in the Feega editor, like clicking Stop test.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const reply = await ask('/swarm/stop', project);
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return { ok: true };
      }
    },
    feega_swarm_report: {
      description: 'The report of the finished Test with agents run as markdown: verdicts, aggregate and where the personas struggled. Same text as Copy report in the Agents tab.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const reply = await ask('/swarm/report', project);
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return { report: reply.report };
      }
    },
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
        summary: z.string().optional().describe('For done: one line of what happened'),
        mood: z.object({ patience: METER, satisfaction: METER, frustration: METER, confusion: METER, reason: z.string().describe('Why the mood changed, one short phrase') }).optional().describe('How this step felt to the persona: small deltas, at most 20 per meter'),
        verdict: z
          .object({
            would_buy: z.enum(['yes', 'maybe', 'no']),
            would_sign_up: z.enum(['yes', 'no']),
            need_fit: z.number().int().min(1).max(5).describe('Does this solve a problem I have? 1 to 5'),
            price_reaction: z.object({ reaction: z.enum(['cheap', 'fair', 'expensive']), reason: z.string() }).optional().describe('Only if a price was seen'),
            trust: z.number().int().min(1).max(5),
            top_objection: z.string().describe('One line'),
            what_would_change_my_mind: z.string().describe('One line'),
            quote: z.string().describe('One or two sentences in the persona voice, about what it saw'),
            nps: z.number().int().min(0).max(10)
          })
          .optional()
          .describe('For done: the closing interview of the persona')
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
