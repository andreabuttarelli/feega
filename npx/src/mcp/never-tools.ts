import { z } from 'zod';
import { neverAgainStore } from '../../../inspect/src/host/never-again/never-again-store';
import { cleanNeverText, NeverWhere } from '../../../inspect/src/never-again/never-again';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

export type NeverToolsDeps = {
  ask: Ask;
  hasEditor: (project?: string) => boolean;
  cwd: string;
};

export const NEVER_AGAIN_INSTRUCTIONS = 'When the user tells you, in any language, never to suggest, propose, or offer something again, call feega_never_suggest with what they said in their own words.';

const EMPTY_TEXT = 'Tell feega_never_suggest what never to suggest again, in the user words.';
const FAILED = 'Could not save the rule.';
const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

export function neverTools({ ask, hasEditor, cwd }: NeverToolsDeps): Record<string, Tool> {
  return {
    feega_never_suggest: {
      description: 'Record something the user never wants any Feega agent to suggest again. Call this whenever the user tells you, in any language or phrasing, to stop suggesting, offering, or proposing something. Pass it in the user words. From then on every Feega agent receives it as a standing instruction.',
      input: {
        text: z.string().describe('What never to suggest again, in the user words'),
        project: PROJECT
      },
      run: async ({ text, project }: { text: string; project?: string }) => {
        const cleaned = cleanNeverText(text);
        if (cleaned === null) {
          throw new Error(EMPTY_TEXT);
        }

        if (hasEditor(project)) {
          const reply = await ask('/never-again/add', project, { text: cleaned });
          if (reply.ok === false) {
            throw new Error(typeof reply.error === 'string' ? reply.error : FAILED);
          }

          return { saved: true, entry: reply.entry };
        }

        const entry = await neverAgainStore(() => project ?? cwd).add({ text: cleaned, where: NeverWhere.Chat });
        if (!entry) {
          throw new Error(EMPTY_TEXT);
        }

        return { saved: true, entry };
      }
    }
  };
}
