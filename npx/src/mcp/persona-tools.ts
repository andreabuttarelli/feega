import { z } from 'zod';
import { personasStore } from '../../../inspect/src/host/personas-store';
import { reviewsStore } from '../../../inspect/src/host/reviews-store';
import { briefOf } from '../../../inspect/src/personas/mapping';
import { Device, type BuyerPersona } from '../../../inspect/src/personas/persona';
import { ReviewStatus } from '../../../inspect/src/personas/reviews';
import { Severity } from '../../../inspect/src/webview/swarm-scenario';
import { Shots } from './shots';
import type { Tool } from './tools';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');

export const REVIEW_INSTRUCTIONS = 'Review this screen as the persona, in their voice, from the picture and the outline only. Look at clarity of the first read, whether their goals are served, what would frustrate them, tap targets and text size on their device, and whether the price fits what they would pay. For each real problem call feega_review with action note and route, persona, the selector or source file:line from the outline, one or two sentences in the persona voice, and a severity (friction or blocker). Also resolve earlier notes that are now fixed: call feega_review with action note and their id and status resolved. Do not praise; only problems.';

const unknownPersona = (slug: string, known: BuyerPersona[]) => new Error(`No persona ${slug}. Saved personas: ${known.map((p) => p.slug).join(', ') || 'none'}. Ask the user.`);

export function personaTools(answer: Answer, cwd: string): Record<string, Tool> {
  async function rootOf(project?: string): Promise<string> {
    const reply = await answer('/root', { project }).catch(() => ({}) as Record<string, unknown>);

    return typeof reply.root === 'string' && reply.root !== '' ? reply.root : (project ?? cwd);
  }

  return {
    feega_review_screen: {
      description: `Review one screen as a saved persona. Returns feega_look (screenshot and outline) at the persona device, the persona profile, and the notes already open for this persona on this page. ${REVIEW_INSTRUCTIONS} Needs Feega open in this project and at least one saved persona.`,
      input: { project: PROJECT, route: z.string().describe('Route of the page, like /pricing'), persona: z.string().describe('Persona slug from .feega/personas'), device: z.nativeEnum(Device).optional().describe('Default: the device of the persona') },
      run: async ({ project, route, persona, device }: { project?: string; route: string; persona: string; device?: Device }) => {
        const root = await rootOf(project);
        const known = await personasStore(root).list();
        const found = known.find((one) => one.slug === persona);
        if (!found) {
          throw unknownPersona(persona, known);
        }
        const on = device ?? found.device;
        const reply = await answer(`/look?${new URLSearchParams({ route, device: on })}`, { project });
        if (typeof reply.error === 'string') {
          throw new Error(reply.error);
        }
        const notes = (await reviewsStore(root).list()).filter((note) => note.route === route && note.persona === persona && note.status !== ReviewStatus.Resolved);

        return new Shots(reply.png as string, { look: reply.look, persona: { slug: found.slug, device: on, profile: briefOf(found) }, notes, instructions: REVIEW_INSTRUCTIONS });
      }
    },
    feega_review_note: {
      description: 'Store a UI/UX review note from a persona. It shows pinned to the element in the Feega editor and in the Tests tab, with Fix with agent. Give route, persona, text and severity to add one; pass selector or source (file:line, from the outline) to pin it. Pass id with status resolved, or with new text, to update a note after a re-review.',
      input: {
        project: PROJECT,
        id: z.string().optional().describe('Id of an existing note to update'),
        route: z.string().optional(),
        persona: z.string().optional().describe('Persona slug'),
        selector: z.string().optional(),
        source: z.string().optional().describe('file:line of the element'),
        text: z.string().optional(),
        severity: z.nativeEnum(Severity).optional(),
        status: z.nativeEnum(ReviewStatus).optional()
      },
      run: async ({ project, id, route, persona, selector, source, text, severity, status }: Record<string, any>) => {
        const store = reviewsStore(await rootOf(project));
        if (id) {
          const patch = Object.fromEntries(Object.entries({ text, severity, status }).filter(([, value]) => value !== undefined));
          const next = await store.update(id, patch);
          if (!next) {
            throw new Error(`No review note ${id}.`);
          }

          return { id: next.id, status: next.status };
        }
        if (!route || !persona || !text) {
          throw new Error('A new note needs a route, a persona and a text.');
        }
        const added = await store.add({ route, persona, selector, source, text, severity: severity ?? Severity.Friction });

        return { id: added.id, status: added.status };
      }
    }
  };
}
