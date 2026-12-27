import { z } from 'zod';
import { ElementMode, MAX_STEPS, ShowAction, ShowKind } from '../../../inspect/src/agents/show-steps';
import { Drop } from '../../../inspect/src/view-places';
import type { Tool } from './tools';

type Show = (query: string, project?: string) => Promise<Record<string, unknown>>;

export const SHOW_INSTRUCTIONS = 'Move what the user sees with feega_show: open a page (with slug and language), board, view, table, flow, the design system, the changes or a document (a Markdown file of the project, target its path), put one beside another, outline an element, switch device, theme or language. When you made or changed one graphic of a board, open that frame, not the whole board: {"action":"open","kind":"board","target":"posters","frame":"launch"}. Several steps run in order. Example: {"steps":[{"action":"device","value":"phone"},{"action":"element","route":"/","selector":"#faq"}]}. The person can see several views at once, in columns and one under the other, and the chat sits on the left or the right. When seeing things together helps, use {"action":"place","kind":"flow","where":"right"} then {"action":"place","kind":"changes","where":"below"}, and {"action":"chat","value":"right"} for the chat. Only one page or board is live at a time, every other kind can stay beside it. fold brings views back together and never closes a tab. The answer carries the layout that came out. Call it with the step now to read what the user has open. Each step answers done, offered or not-possible: report only what was done, and say an offered move waits until the user clicks. Never repeat an offered move. For an element, take the selector from the source, never guess it; when it comes back not-possible, read the source again and try once more.';

const STEP = z
  .object({
    action: z.nativeEnum(ShowAction).describe('open: a tab. focus: a tab already open. side: put it beside the current tab. element: select or outline an element. device: desktop, tablet or phone. theme, language: switch. play, stop: the page preview. panel: value layers, with on true or false. chat: put the chat on the left or right, in value. place: put a tab in its own view, or in the view of another tab. fold: close the view of the tab in target and keep its tabs in the next view, or go back to one view without target. close: a tab you opened. now: read what the user sees.'),
    kind: z.nativeEnum(ShowKind).optional().describe('What to open or focus, with open, focus, side and place'),
    target: z.string().optional().describe('The route with its slug such as /blog/hello, the board id, the view or table id, the path of a Markdown file with document; with flow, the id of the flow to light on the map. With place and fold and no kind: the id of an open tab, from now'),
    frame: z.string().optional().describe('With open and kind board: the item id of one frame, image, app view or component of the board. It opens alone in its own tab, named after it'),
    language: z.string().optional().describe('Language code of a page, such as it'),
    route: z.string().optional().describe('With element: the page route the element is on'),
    selector: z.string().optional().describe('With element: CSS selector'),
    mode: z.nativeEnum(ElementMode).optional().describe('With element: outline (default) or select'),
    value: z.string().optional().describe('With device, theme, language, panel or chat: the value. With element: the card to point at, desktop or phone (default the device shown)'),
    on: z.boolean().optional().describe('With panel: on or off'),
    where: z.nativeEnum(Drop).optional().describe('With place: which side of the other view to split, right by default. middle joins it as one more tab'),
    beside: z.string().optional().describe('With place: the id of a tab in the view to split, from now. The view in use by default'),
    share: z.number().min(15).max(85).optional().describe('With place: size of the new view, in percent of the width, or of the height when it is stacked'),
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
