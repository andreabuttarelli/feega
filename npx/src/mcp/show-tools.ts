import { z } from 'zod';
import { BarCommand, BarOp } from '../../../inspect/src/agents/top-bar';
import { ElementMode, PanelMode, MAX_STEPS, Outcome, ShowAction, ShowKind } from '../../../inspect/src/agents/show-steps';
import { Drop } from '../../../inspect/src/view-places';
import type { Tool } from './tools';

type Show = (query: string, project?: string) => Promise<Record<string, unknown>>;

export const SHOW_INSTRUCTIONS = 'Move what the user sees with feega_show: open a page (with slug and language), board, view, table, flow, the design system, the changes or a document (a Markdown file of the project, target its path), put one beside another, outline an element, switch device, theme or language. When you made or changed one graphic of a board, open that frame, not the whole board: {"action":"open","kind":"board","target":"posters","frame":"launch"}. To show something inside the chat, use {"action":"present","kind":"board","target":"posters","frame":"launch"}. Several steps run in order. Example: {"steps":[{"action":"device","value":"phone"},{"action":"element","route":"/","selector":"#faq"}]}. The person can see several views at once, in columns and one under the other: together they are one tab, a group. The chat sits on the left or the right. When seeing things together helps, use {"action":"place","kind":"flow","where":"right"} then {"action":"place","kind":"changes","where":"below"}, and {"action":"chat","value":"right"} for the chat. Two pages or boards can be live at once, one more waits until the user opens it there. Every other kind can stay beside them. {"action":"focus","target":"group1"} brings a group or an open tab forward, and separate takes one view, or a whole group, back to tabs of their own and closes nothing. The answer carries the layout that came out. Call it with the step now to read what the user has open. Each step answers done, offered or not-possible: report only what was done, and say an offered move waits until the user clicks. Never repeat an offered move. For an element, take the selector from the source, never guess it; when it comes back not-possible, read the source again and try once more.';

const { Bar: _bar, ...STEP_ACTIONS } = ShowAction;

const STEP = z
  .object({
    action: z.nativeEnum(STEP_ACTIONS).describe('open: a tab. focus: a tab already open, or a whole group with its id in target. side: put it beside the current tab. element: select or outline an element. device: desktop, tablet or phone. theme, language: switch. play, stop: the page preview. panel: value layers, with on true or false. chat: put the chat on the left or right, in value; with the title of another chat in target, open it in its own panel, value left or right, mode docked or overlay, x and y to place an overlay, on false to close the panel (the chat keeps running). place: show a tab beside another one, as one group. separate: give the tab in target its own tab again, or every view of the group in target, or of the open group without target. present: show a still of a page (target the route, value one device or none for all), a board, or one frame (frame) inside the chat, without opening anything: write the path the answer gives in your message. close: a tab you opened. now: read what the user sees.'),
    kind: z.nativeEnum(ShowKind).optional().describe('What to open or focus, with open, focus, side and place'),
    target: z.string().optional().describe('The route with its slug such as /blog/hello, the board id, the view or table id, the path of a Markdown file with document; with flow, the id of the flow to light on the map. With place, separate and focus and no kind: the id of an open tab or group, from now'),
    frame: z.string().optional().describe('With open and kind board: the item id of one frame, image, app view or component of the board. It opens alone in its own tab, named after it'),
    language: z.string().optional().describe('Language code of a page, such as it'),
    route: z.string().optional().describe('With element: the page route the element is on'),
    selector: z.string().optional().describe('With element: CSS selector'),
    mode: z.union([z.nativeEnum(ElementMode), z.nativeEnum(PanelMode)]).optional().describe('With element: outline (default) or select. With chat and target: docked or overlay'),
    x: z.number().optional().describe('With chat and target: left edge of an overlay in pixels'),
    y: z.number().optional().describe('With chat and target: top edge of an overlay in pixels'),
    value: z.string().optional().describe('With device, theme, language, panel or chat: the value. With element: the card to point at, desktop or phone (default the device shown)'),
    on: z.boolean().optional().describe('With panel: on or off'),
    where: z.nativeEnum(Drop).optional().describe('With place: which side of the other view, right by default'),
    beside: z.string().optional().describe('With place: the id of a tab in the view to split, from now. The view in use by default'),
    share: z.number().min(15).max(85).optional().describe('With place: size of the new view, in percent of the width, or of the height when it is stacked'),
    label: z.string().max(40).optional().describe('A few words on the outline')
  })
  .strict();

const BAR_DOES = {
  steps: z.array(STEP).min(1).max(MAX_STEPS).optional().describe('Steps of feega_show to run on the click: open a page, board, view or flow, or arrange the views'),
  ask: z.string().max(600).optional().describe('A sentence put in the chat box for the user to send'),
  link: z.string().optional().describe('A full https address, opened outside'),
  command: z.nativeEnum(BarCommand).optional().describe('A command of the editor')
};

const BAR_ROW = z.object({ separator: z.literal(true).optional(), label: z.string().max(48).optional(), icon: z.string().optional(), checked: z.boolean().optional(), ...BAR_DOES }).strict();

const BAR_ITEM = z
  .object({
    id: z.string().describe('Small letters, numbers and dashes. An id already in the bar is replaced'),
    label: z.string().max(24).optional(),
    icon: z.string().optional().describe('Name of an icon, such as rocket. An unknown name is refused with the list'),
    title: z.string().max(48).optional().describe('The tooltip, needed with only an icon'),
    menu: z.array(BAR_ROW).min(1).max(20).optional().describe('Makes it a dropdown menu: each row has a label and exactly one of steps, ask, link or command, or is {"separator":true}'),
    ...BAR_DOES
  })
  .strict();

const NOW = 'now';

export const BAR_INSTRUCTIONS = 'Add, change, move or remove buttons and dropdown menus at the right of the tab bar, when the user asks for a shortcut there. Each one does exactly one of steps, ask, link or command, and only on the click of the user. Nothing else can run. Share, publish and full screen stay as they are. Example: {"op":"put","item":{"id":"pricing","label":"pricing","icon":"rocket","steps":[{"action":"open","kind":"page","target":"/pricing"}]}}. The answer is the bar that came out.';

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
    },
    feega_top_bar: {
      description: BAR_INSTRUCTIONS,
      input: {
        project: z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder'),
        op: z.enum([NOW, ...Object.values(BarOp)]).describe('put: add an item, or replace the one with its id. move: before another item, or to the end. remove: take it out. now: read the bar'),
        item: BAR_ITEM.optional().describe('With put'),
        id: z.string().optional().describe('With move and remove: the item'),
        before: z.string().optional().describe('With put and move: the id of the item it goes before, at the end by default')
      },
      run: async ({ project, op, ...bar }: { project?: string; op: string }) => {
        const step = op === NOW ? { action: ShowAction.Now } : { action: ShowAction.Bar, bar: { op, ...bar } };
        const reply = await show(new URLSearchParams({ steps: JSON.stringify([step]), ...(chat && { chat }) }).toString(), project);
        const [result] = (reply.results as { outcome: string; note?: string }[] | undefined) ?? [];
        if (reply.ok !== true || result?.outcome === Outcome.NotPossible) {
          throw new Error(String(reply.error ?? result?.note));
        }

        return { outcome: result?.outcome, bar: (reply.seeing as { bar?: unknown } | undefined)?.bar ?? [] };
      }
    }
  };
}
