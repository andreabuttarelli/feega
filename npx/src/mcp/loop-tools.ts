import { z } from 'zod';
import { designBrief } from '../../../inspect/src/host/agent-loop/design-brief';
import { DESIGN_LOOP } from './design-loop';
import { Device } from '../../../inspect/src/host/agent-loop/frames';
import { DriftKind, LinkAction, detachedButtons, linkColours, unlinkedColours } from '../../../inspect/src/host/agent-loop/unlinked';
import { Shots } from './shots';
import type { Tool } from './tools';

export type Ask = { project?: string };

export type Answer = (path: string, ask: Ask, body?: unknown) => Promise<Record<string, unknown>>;

export type Editing = (ask: Ask) => boolean;

type LinkInput = Ask & { token?: string; file?: string; line?: number; action?: LinkAction };

type LoopInput = Ask & { route?: string; device?: Device; variant?: string };

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');
const ROUTE = z.string().optional().describe('Route of the page, like /pricing. Default: /');
const ROUTE_SHOWN = z.string().optional().describe('Route of the page, like /pricing. Default: the page shown in the editor');
const AGENT = z.string().optional().describe('Your name, shown in the editor as the one who ran the score. Default: your Feega agent name');
const DEVICE = z.nativeEnum(Device).optional().describe('desktop (1440), tablet (768) or phone (390)');
const VARIANT = z.string().optional().describe('Variant id from feega_variant list or create; default: the base page');
const DEFAULT_ROUTE = '/';
const VIA_EDITOR = 'editor';
const WROTE_DIRECTLY = 'No Feega editor is running, so the files were written directly. This change is not in the editor undo or Changes: review it with git diff.';

const pathOf = (path: string, query: Record<string, string | undefined>): string => {
  const params = new URLSearchParams(Object.entries(query).flatMap(([key, value]) => (value === undefined ? [] : [[key, value]])));

  return params.size === 0 ? path : `${path}?${params}`;
};

const refused = (answer: Record<string, unknown>): void => {
  if (typeof answer.error === 'string') {
    throw new Error(answer.error);
  }
};

export function loopTools(answer: Answer, cwd: string, editing: Editing, chat?: string): Record<string, Tool> {
  async function shots(path: string, ask: Ask, key: string): Promise<Shots> {
    const reply = await answer(path, ask);
    refused(reply);

    return new Shots(reply.png as string, { [key]: reply[key] });
  }

  async function linked(kind: DriftKind, { project, token, file, line, action = LinkAction.Link }: LinkInput) {
    if (editing({ project })) {
      const reply = await answer('/design/link', { project }, { kind, token, file, line, action });
      refused(reply);

      return { ...reply, via: VIA_EDITOR };
    }
    const out = await linkColours(project ?? cwd, { kind, token, file, line, action });
    if (!out.ok) {
      throw new Error(out.reason);
    }

    return { ...out, note: WROTE_DIRECTLY };
  }

  return {
    feega_look: {
      description:
        'See a page the way a visitor does: a screenshot at the chosen device width, plus an outline of the visible elements, one line each: role, text, size, position, text and background colour, font, and the source file:line it comes from. Flags text with low contrast. Pass variant to look at a design variant instead of the base page. Use it after every edit, on desktop and phone, then critique what you see. Needs Feega open in this project with feega-source-map; no sign-in.',
      input: { route: ROUTE, device: DEVICE, variant: VARIANT, project: PROJECT },
      run: ({ project, route = DEFAULT_ROUTE, device = Device.Desktop, variant }: LoopInput) => shots(pathOf('/look', { route, device, variant }), { project }, 'look')
    },
    feega_check: {
      description:
        'Check the running app for problems: broken links, uncaught errors, failed requests, sideways scroll on a phone, clipped text. Each issue has its route, severity, message and the source file:line when the element is mapped. Pass route for one page (checked on phone and desktop), or leave it out to check every static route on phone. Pass variant to check a design variant instead of the base page. Fix errors first, then run it again.',
      input: { route: ROUTE, device: DEVICE, variant: VARIANT, project: PROJECT },
      run: async ({ project, route, device, variant }: LoopInput) => {
        const reply = await answer(pathOf('/check', { route, device, variant }), { project });
        refused(reply);

        return { check: reply.check };
      }
    },
    feega_score: {
      description:
        'The design score of a page, measured in a headless browser on desktop and phone, and shown in the editor exactly as if the user had clicked Audit design: the Checks menu gets the score and the findings are pinned on the elements. Returns the overall score, the desktop and phone scores, each category, and every finding with its selector, source file:line, measured value, why it matters and how to fix it. Pass route for one page; the default is the page shown in the editor. Run it after every UI change, and again after fixing to confirm the score rose. Needs Feega open in this project and Chrome or Chromium.',
      input: { route: ROUTE_SHOWN, agent: AGENT, project: PROJECT },
      run: async ({ project, route, agent }: LoopInput & { agent?: string }) => {
        const reply = await answer(pathOf('/score', { route, agent, chat }), { project });
        refused(reply);

        return reply;
      }
    },
    feega_compare: {
      description:
        'Put the base page and a design variant side by side as one image, with the source lines the variant changes. Use it once at the end of the loop, to show the human what changed. The variant is left for the human to apply: never apply it yourself.',
      input: { variant: z.string().describe('Variant id from feega_variant list or create'), route: ROUTE, device: DEVICE, project: PROJECT },
      run: ({ project, route = DEFAULT_ROUTE, device = Device.Desktop, variant }: LoopInput) => shots(pathOf('/compare', { route, variant, device }), { project }, 'compare')
    },
    feega_design_brief: {
      description:
        'The design context of this project, to keep edits consistent: colour, font, text style, spacing, radius and shadow tokens with their uses, the type scale, the breakpoints, the themes, and the contents of DESIGN.md when the project has one. Read it before the first edit and reuse these values instead of inventing new ones. Reads the project folder; no editor needed.',
      input: { project: PROJECT },
      run: ({ project }: Ask) => designBrief(project ?? cwd)
    },
    feega_design_loop: {
      description: 'The steps to improve a page by looking at it.',
      input: {},
      run: async () => ({ steps: DESIGN_LOOP })
    },
    feega_unlinked_colors: {
      description:
        'Style drift: raw colours (hex, rgb, hsl, oklch, named, Tailwind arbitrary values, inline styles, gradient stops) in the source that equal, or are within a barely visible difference of, a colour style or token the project already has. Per style: the count and each occurrence with file:line, the literal and the reference that would replace it. Translucent variants are a different value. Exceptions the human marked are left out. Reads the project folder; no editor needed. Link what it lists with feega_tokens link_colors.',
      input: { project: PROJECT },
      run: ({ project }: Ask) => unlinkedColours(project ?? cwd)
    },
    feega_unlinked_text: {
      description:
        'Style drift in type: text declared with a hand-written font-size (with weight, line height or letter spacing) that equals or nearly equals a text style the project has (theme token or Tailwind preset), and one-off combinations repeated 3 or more times. Per style: each occurrence with file:line and the reference that would replace it. Link with feega_tokens link_text. Reads the project folder; no editor needed.',
      input: { project: PROJECT },
      run: ({ project }: Ask) => unlinkedColours(project ?? cwd, DriftKind.Text)
    },
    feega_link_text: {
      description: 'Replace hand-written font sizes with the text style they match: var(--text-x) in CSS and inline styles, the Tailwind class in class lists. Narrow it with token (like text-lg), file and line. Pass action except to keep one raw on purpose (saved in .feega/design.json). With Feega open it goes through the editor, so it lands in its undo and Changes; otherwise it writes the files directly and says so.',
      input: { token: z.string().optional().describe('Text style, like text-lg'), file: z.string().optional(), line: z.number().int().optional(), action: z.nativeEnum(LinkAction).optional(), project: PROJECT },
      run: (input: LinkInput) => linked(DriftKind.Text, input)
    },
    feega_unlinked_sizes: {
      description:
        'Style drift in spacing, radius, height and shadow: values written by hand (CSS, inline styles, Tailwind arbitrary classes) that equal or nearly equal a step of the project scale, like 17px where the scale has 16px. Per step: each occurrence with file:line and the reference that would replace it. Link with feega_tokens link_sizes. Reads the project folder; no editor needed.',
      input: { project: PROJECT },
      run: ({ project }: Ask) => unlinkedColours(project ?? cwd, DriftKind.Scale)
    },
    feega_link_sizes: {
      description: 'Replace hand-written spacing, radius, height and shadow values with the step of the project scale they are next to. Narrow it with token (like --spacing-4), file and line. Pass action except to keep one raw on purpose (saved in .feega/design.json). With Feega open it goes through the editor, so it lands in its undo and Changes; otherwise it writes the files directly and says so.',
      input: { token: z.string().optional().describe('Scale step, like --spacing-4'), file: z.string().optional(), line: z.number().int().optional(), action: z.nativeEnum(LinkAction).optional(), project: PROJECT },
      run: (input: LinkInput) => linked(DriftKind.Scale, input)
    },
    feega_detached_buttons: {
      description:
        'Buttons that skip the shared one: finds the Button component or button class the project uses most, then lists every raw button, a styled as a button and role=button, with file:line, the nearest variant and how it differs (padding, radius, colour, font). Replace each with the shared Button yourself, keeping its label and handlers; this is not a mechanical edit. Reads the project folder; no editor needed.',
      input: { project: PROJECT },
      run: ({ project }: Ask) => detachedButtons(project ?? cwd)
    },
    feega_link_colors: {
      description:
        'Replace raw colours with the reference to the colour style they equal: var(--x), or the Tailwind class of a theme colour. Narrow it with token (one style), file and line; with none of them it links every unlinked colour. With Feega open it goes through the editor, so it lands in its undo and Changes; otherwise it writes the files in the project folder directly and says so. Pass action except to keep an occurrence raw on purpose: it is saved in .feega/design.json and no longer listed. Run feega_tokens unlinked_colors first.',
      input: { token: z.string().optional().describe('Colour style, like --white'), file: z.string().optional().describe('Project-relative file path'), line: z.number().int().optional(), action: z.nativeEnum(LinkAction).optional().describe('link (default) or except'), project: PROJECT },
      run: (input: LinkInput) => linked(DriftKind.Colour, input)
    }
  };
}
