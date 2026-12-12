import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { personasStore } from '../../../inspect/src/host/personas-store';
import { listRoutes } from '../../../inspect/src/host/project-routes';
import { reviewsStore } from '../../../inspect/src/host/reviews-store';
import { briefOf } from '../../../inspect/src/personas/mapping';
import { Device, slugOf, type BuyerPersona } from '../../../inspect/src/personas/persona';
import { ReviewStatus } from '../../../inspect/src/personas/reviews';
import { Severity } from '../../../inspect/src/webview/swarm-scenario';
import { Shots } from './shots';
import type { Tool } from './tools';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');
const LEVEL = z.number().int().min(1).max(5);
const MAX_COPY = 6000;
const HOME = '/';

const PERSONA = z.object({
  name: z.string(),
  role: z.string().describe('Job title or role, such as Head of design'),
  companyType: z.string().describe('Kind of company, such as 12 person design agency'),
  goals: z.string().describe('What they come to the product to get done, one per line'),
  frustrations: z.string().describe('What annoys them in tools like this'),
  techSavvy: LEVEL.describe('1 beginner, 5 expert'),
  device: z.nativeEnum(Device),
  patience: LEVEL.describe('1 leaves fast, 5 keeps trying'),
  priceSensitivity: LEVEL.describe('1 does not care, 5 decides on price'),
  wouldPay: z.string().describe('What they would pay, such as 20 euro a month'),
  notes: z.string().optional().describe('Anything else, in prose')
});

export const SUGGEST_INSTRUCTIONS = 'Draft 3 or 4 buyer personas for this product from the copy below: who would really buy it, each with a different job, device and mindset. Base them on what the pages say, do not invent features. Then call feega_personas_write with all of them. Do not repeat the personas in existing.';

export const REVIEW_INSTRUCTIONS = 'Review this screen as the persona, in their voice, from the picture and the outline only. Look at clarity of the first read, whether their goals are served, what would frustrate them, tap targets and text size on their device, and whether the price fits what they would pay. For each real problem call feega_review_note with route, persona, the selector or source file:line from the outline, one or two sentences in the persona voice, and a severity (friction or blocker). Also resolve earlier notes that are now fixed: call feega_review_note with their id and status resolved. Do not praise; only problems.';

const readText = async (file: string) => (await readFile(file, 'utf8').catch(() => '')).slice(0, MAX_COPY);

const unknownPersona = (slug: string, known: BuyerPersona[]) => new Error(`No persona ${slug}. Saved personas: ${known.map((p) => p.slug).join(', ') || 'none'}. Ask the user, or draft some with feega_personas_suggest.`);

export function personaTools(answer: Answer, cwd: string): Record<string, Tool> {
  const rootOf = (project?: string) => project ?? cwd;

  return {
    feega_personas_suggest: {
      description: 'The material to draft buyer personas from: the README, the copy of the home page and the route list of this project, plus the personas already saved. Draft 3 or 4 personas from it and save them with feega_personas_write. Reads the project folder; no editor needed.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const root = rootOf(project);
        const routes = await listRoutes(root).catch(() => []);
        const home = routes.find((page) => page.route === HOME);

        return {
          readme: await readText(join(root, 'README.md')),
          landing: home?.file ? await readText(join(root, home.file)) : '',
          routes: routes.map((page) => page.route),
          existing: (await personasStore(root).list()).map((persona) => persona.slug),
          instructions: SUGGEST_INSTRUCTIONS
        };
      }
    },
    feega_personas_write: {
      description: 'Save buyer personas as markdown files in .feega/personas of the project, shared through git. A persona with the same name is replaced. The Feega editor shows them in the Personas screen at once.',
      input: { project: PROJECT, personas: z.array(PERSONA).min(1).max(12) },
      run: async ({ project, personas }: { project?: string; personas: Omit<BuyerPersona, 'slug' | 'notes'>[] & { notes?: string }[] }) => {
        const store = personasStore(rootOf(project));
        const saved = await Promise.all(personas.map((persona) => store.save({ ...(persona as Omit<BuyerPersona, 'slug' | 'notes'>), notes: persona.notes ?? '', slug: slugOf(persona.name) })));

        return { saved: saved.map((persona) => persona.slug) };
      }
    },
    feega_review_screen: {
      description: `Review one screen as a saved persona. Returns feega_look (screenshot and outline) at the persona device, the persona profile, and the notes already open for this persona on this page. ${REVIEW_INSTRUCTIONS} Needs Feega open in this project and at least one saved persona.`,
      input: { project: PROJECT, route: z.string().describe('Route of the page, like /pricing'), persona: z.string().describe('Persona slug from .feega/personas'), device: z.nativeEnum(Device).optional().describe('Default: the device of the persona') },
      run: async ({ project, route, persona, device }: { project?: string; route: string; persona: string; device?: Device }) => {
        const root = rootOf(project);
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
        const store = reviewsStore(rootOf(project));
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
