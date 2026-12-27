import { z } from 'zod';
import { ElementMode, MAX_STEPS, ShowAction, ShowKind } from '../../../inspect/src/agents/show-steps';
import type { Tool } from './tools';

type Show = (query: string, project?: string) => Promise<Record<string, unknown>>;

export const SHOW_INSTRUCTIONS = 'Move what the user sees with feega_show: open a page (with slug and language), board, view, table, flow, the design system, the changes or a document (a Markdown file of the project, target its path), put one beside another, outline an element, switch device, theme or language. When you made or changed one graphic of a board, open that frame, not the whole board: {"action":"open","kind":"board","target":"posters","frame":"launch"}. Several steps run in order. Example: {"steps":[{"action":"device","value":"phone"},{"action":"element","route":"/","selector":"#faq"}]}. Call it with the step now to read what the user has open. Each step answers done, offered or not-possible: report only what was done, and say an offered move waits until the user clicks. Never repeat an offered move. For an element, take the selector from the source, never guess it; when it comes back not-possible, read the source again and try once more.';

const STEP = z
  .object({
    action: z.nativeEnum(ShowAction).describe('open: a tab. focus: a tab already open. side: put it beside the current tab. element: select or outline an element. device: desktop, tablet or phone. theme, language: switch. play, stop: the page preview. panel: value layers, with on true or false. close: a tab you opened. now: read what the user sees.'),
    kind: z.nativeEnum(ShowKind).optional().describe('What to open or focus, with open, focus and side'),
    target: z.string().optional().describe('The route with its slug such as /blog/hello, the board id, the view or table id, the path of a Markdown file with document; with flow, the id of the flow to light on the map'),
    frame: z.string().optional().describe('With open and kind board: the item id of one frame, image, app view or component of the board. It opens alone in its own tab, named after it'),
    language: z.string().optional().describe('Language code of a page, such as it'),
    route: z.string().optional().describe('With element: the page route the element is on'),
    selector: z.string().optional().describe('With element: CSS selector'),
    mode: z.nativeEnum(ElementMode).optional().describe('With element: outline (default) or select'),
    value: z.string().optional().describe('With device, theme, language or panel: the value. With element: the card to point at, desktop or phone (default the device shown)'),
    on: z.boolean().optional().describe('With panel: on or off'),
    label: z.string().max(40).optional().describe('A few words on the outline')
  })
  .strict();

export function showTools(show: Show, chat?: string): Record<string, Tool> {
  return {
    feega_show: {
      description: `Change what the user sees in the Feega editor: open a tab, bring one forward, put it beside another, outline an element, switch device, theme or language. ${SHOW_INSTRUCTIONS}`,
      input: {
        project: z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder'),
        steps: z.array(STEP).min(1).max(MAX_STEPS).describe('In order, for example open /pricing in en, device phone, element outline the button'),
        why: z.string().max(120).optional().describe('Why, in a few words: it shows in the line offered to the user')
      },
      run: async ({ project, steps, why }: { project?: string; steps: unknown[]; why?: string }) => {
        const query = new URLSearchParams({ steps: JSON.stringify(steps), ...(why && { why }), ...(chat && { chat }) });
        const reply = await show(`${query.toString()}`, project);
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return reply;
      }
    }
  };
}
