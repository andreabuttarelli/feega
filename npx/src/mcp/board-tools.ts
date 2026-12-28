import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { z } from 'zod';
import { blankComponent, parseComponent, serializeComponent, withArea, withVariants, type ComponentSpec, type Variant } from '../../../packages/boards/src/component';
import { answer as boardAnswer, type Ask, type Reply } from '../../../packages/boards/src/files';
import { IMAGE_MIME, extOfImage, linkContent } from '../../../packages/boards/src/kinds';
import { sizeOfFrameSource } from '../../../packages/boards/src/frame';
import { guideOf, labelOfFlavor, type FrameSupport } from '../../../packages/boards/src/frame-flavor';
import { DEVICE_SIZE, Device, ItemKind } from '../../../packages/boards/src/model';
import { Place } from '../../../inspect/src/agents/agent-place-kind';
import { drawsFrames } from '../../../packages/boards/src/frame-flavor';
import { logoShape } from '../../../packages/boards/src/starter-logo';
import { FEWEST_POSTS, Look, MOST_POSTS, Mood } from '../../../packages/boards/src/starter-posts';
import type { Tell } from './point-tools';
import { COMPONENT_SPACE, MOST_COMPONENTS, starterItems, starterPictures, type StarterComponent, type StarterPick } from '../../../packages/boards/src/starter';
import { VIEW_DEVICES, ViewStepKind, blankView, labelOfStep, parseView, serializeView, type ViewState, type ViewStep } from '../../../packages/boards/src/view';
import { heldNotes } from '../../../packages/boards/src/view-replay';
import { CanvasTarget, canvasShotQuery } from '../../../inspect/src/agents/canvas-shot';
import { Picture, type Tool } from './tools';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');
const BOARD = z.string().describe('Board id, the folder name under .feega/boards');
const ITEM = z.string().describe('Item id, from feega_board_read');
const DEFAULT_AUTHOR = 'Agent';
const HUG = 'hug';
const HUG_SIDE = 0;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const CAPTURE_FAILED = 'Feega could not capture the tab. Open the Feega panel and wait for the page to load.';

export const DIRECTIONS_INSTRUCTIONS = 'To explore, make a direction: feega_board_item_add with kind frame and idea, the direction in one line of your own words, a name, and device (phone, tablet, desktop or none). Feega draws the device frame and lands the directions side by side; the frame starts empty and named, so add each direction before you draw it, then fill it with feega_board_item_update. The size comes from the device (phone 390x844, tablet 820x1180, desktop 1280x800): the root element fills it. One call adds one direction; how many, and how they differ, is your call, unless the person gave a number. Make them truly different, not one recoloured. Real names, texts and numbers for the theme, never Lorem ipsum. A direction is usable: one click on it uses it, Esc leaves; keep state in the frame so screens, lists and buttons work. A frame for a web prototype with an iOS look is a web prototype, not an iOS app: say so. Call feega_board_check before you say it is done: it returns the facts of every frame (errors, cut text, contrast) and you judge. When the person changes an existing page, work on that page, not on a direction.';

export const BOARD_INSTRUCTIONS = 'Boards are free canvases of text, images, links, docs and graphic frames, saved as files in .feega/boards/<board>/: board.json lists the items and each item has its own content file. Use these tools instead of writing those files by hand. Items land under the existing ones unless you give x and y or nextTo, the ids of the items the new one sits beside (it lands to their right). A new item never covers an existing one. When you name an item in your answer, paste the link its add answer gives, [name](feega:element/<board>/<item>): the user clicks it to open the item: a frame, image, app view or component opens alone in its own tab, any other item opens selected on its board. When you made or changed one graphic and want to show it, open it with feega_show: action open, kind board, target the board id, frame the item id. Positions are in canvas pixels and may be negative. A graphic frame (kind frame) is a fixed-size poster, post or card written in the framework of the project, React (.tsx), Svelte (.svelte) or Vue (.vue): the frames field of feega_board_list says which one and how to write it, and a frame in another framework is refused with the reason. Content is the whole source file, one root element whose style states its pixel size (React `width: <w>, height: <h>`, Svelte and Vue `width: <w>px; height: <h>px`); the frame takes that size. Style it with the project own tokens and fonts, for example var(--background), var(--foreground), var(--accent), var(--font-display), read from the project stylesheets first. Inline styles are fine, or in React write a <frame>.module.css next to the frame file in the board folder and import it. There are no breakpoints inside a frame. A poster is read at a glance: few words and large type, at least 28px for body text and 64px or more for the headline on a 1080px wide frame, with room around the text. Give each frame a name. Saving a frame returns facts measured in the rendered frame: text below 24px at 1080px wide (scaled for other widths), text cut or outside the frame, low contrast. Fix each fact and save again. A component (kind component) shows one component of the app on its own with its variants side by side: content is the JSON {"file": "src/Button.tsx", "export": "Button", "area": {"w": 320}, "variants": [{"name": "Primary", "props": {"tone": "primary"}}]}. Variant props live only in the board file and never change the app; use feega_board_component_add and feega_board_component_set instead of writing that JSON. A post made by feega_board_start is a frame with a canvas that carries data-feega-shader (orb, sun, wave, bloom, ribbon, mosaic), data-colour-1 (ground) to data-colour-4 (light), data-speed and data-scale. To recolour it change those attributes and the root background. To make another one copy the source of a post into a new frame, change its title and picture, and put it beside the others. '+ DIRECTIONS_INSTRUCTIONS;

const LOOKS = 'orb: a glowing planet. sun: a dithered sunset. wave: contour lines. bloom: a halftone flower on the brand colour. ribbon: folded ribbons on paper. mosaic: geometric tiles on paper. Use each once, or leave them all out and Feega chooses';

const BEAT_MS = 380;

const areaText = (items: { x: number; y: number; w: number; h: number }[]): string => `${Math.max(...items.map(({ x, w }) => x + w))}x${Math.max(...items.map(({ y, h }) => y + h))}`;

const beat = () => new Promise((done) => setTimeout(done, BEAT_MS));

const STARTER_COMPONENT = z.object({ file: z.string().describe('Source file, relative to the project'), export: z.string().describe('Name of the export; empty for the default export'), name: z.string().describe('Name to show'), props: z.record(z.string(), z.unknown()).describe('Real props') });

const KIND = z.nativeEnum(ItemKind).describe('text, doc (markdown), link (content is the address), image (give file instead of content) frame (content is the source of a .tsx, .svelte or .vue file in the framework of the project, or plain .html when there is no app, with a fixed pixel size) or component (content is the component item JSON; prefer feega_board_component_add)');

const VARIANTS = z.array(z.object({ name: z.string(), props: z.record(z.string(), z.unknown()) })).describe('Variants shown side by side, each with a name and the props it changes');

const NEXT_TO = z.array(z.string()).optional().describe('Item ids to sit beside: the new item lands to their right, top aligned. Use it for "next to these" instead of x and y');

const DEFAULT_DEVICE = 'phone';

const STEP = z.object({
  kind: z.nativeEnum(ViewStepKind).describe('click, submit, input (type into a field), open (a menu or disclosure) or hover'),
  name: z.string().describe('The visible text, label or placeholder of the element to act on'),
  value: z.string().optional().describe('For input: the text to type'),
  nth: z.number().optional().describe('Which one when several elements share the name, from 0'),
  label: z.string().optional().describe('How the step is shown to the user. Default: the kind and the name')
});

const SCROLL = z.union([z.number(), z.object({ text: z.string().describe('Scroll until the element with this text, for example the heading FAQ, is at the top') })]).describe('Pixels from the top, or to the element with a text');

type StepInput = z.infer<typeof STEP>;

const stepOf = ({ kind, name, value, nth, label }: StepInput): ViewStep => ({ kind, label: label ?? labelOfStep(kind, name), src: null, name, ...(nth !== undefined && { nth }), ...(value !== undefined && { value }) });

const scrollOf = (scroll: number | { text: string }): ViewState['scroll'] => (typeof scroll === 'number' ? { top: Math.max(0, Math.round(scroll)), inner: [] } : { top: 0, inner: [], to: scroll.text });

function boxOf(device: string): { w: number; h: number } {
  const box = VIEW_DEVICES[device];
  if (!box) {
    throw new Error(`device must be one of ${Object.keys(VIEW_DEVICES).join(', ')}`);
  }

  return box;
}

const problemOf = (reply: Reply): never => {
  throw new Error(reply.ok ? 'Unexpected reply' : reply.reason);
};

type Measured = { facts: unknown[] } | { notMeasured: string };

const NOT_OPEN = 'Feega is not open in this project, so the frame was not measured';

const guideOfSupport = (support: FrameSupport | undefined) => (support?.ok ? { framework: labelOfFlavor(support.flavor), file: `.${support.ext}`, write: guideOf(support.flavor) } : { unsupported: support?.reason });

const okOr = (reply: Reply): Extract<Reply, { ok: true }> => (reply.ok ? reply : problemOf(reply));

export function boardTools(answer: Answer, cwd: string, send: typeof fetch = fetch): Record<string, Tool> {
  async function rootOf(project?: string): Promise<string> {
    const reply = await answer('/root', { project }).catch(() => ({}) as Record<string, unknown>);

    return typeof reply.root === 'string' && reply.root !== '' ? reply.root : (project ?? cwd);
  }

  const ask = async (project: string | undefined, request: Ask) => okOr(await boardAnswer(await rootOf(project), request, send as never));

  async function imageOf(project: string | undefined, file: string): Promise<{ content: string; ext: string }> {
    const root = await rootOf(project);
    const full = resolve(root, file);
    const inside = relative(root, full);
    const ext = extOfImage(extname(full));
    if (inside.startsWith('..') || isAbsolute(inside) || !ext) {
      throw new Error('file must be a png, jpg, webp, gif or svg inside the project');
    }
    const bytes = await readFile(full);
    if (bytes.length > MAX_IMAGE_BYTES) {
      throw new Error('The image is over 8 MB');
    }

    return { content: `data:${IMAGE_MIME[ext]};base64,${bytes.toString('base64')}`, ext };
  }

  const viewAnswer = (item: Parameters<typeof summary>[0]) => {
    const state = parseView(item.content);

    return { ...summary(item), content: undefined, view: state, notes: state ? heldNotes(state) : [] };
  };

  const linked = <T extends { id: string; name?: string }>(board: string, answered: T) => ({ ...answered, link: `[${answered.name ?? answered.id}](feega:element/${board}/${answered.id})` });

  const answerOf = (item: Parameters<typeof summary>[0]) => (item.kind === ItemKind.View ? viewAnswer(item) : summary(item));

  async function measured(project: string | undefined, board: string, id: string): Promise<Measured> {
    try {
      await answer(`/boards/show?${new URLSearchParams({ board, item: id, open: '1' })}`, { project });
      const reply = await answer(`/canvas-shot?${canvasShotQuery({ target: CanvasTarget.Board, focus: `${board}/${id}`, facts: true })}`, { project });
      const read = typeof reply.note === 'string' ? (JSON.parse(reply.note) as { ok: boolean; facts?: unknown[]; reason?: string }) : null;

      return read?.ok ? { facts: read.facts ?? [] } : { notMeasured: read?.reason ?? NOT_OPEN };
    } catch {
      return { notMeasured: NOT_OPEN };
    }
  }

  const withFacts = async <T extends { kind: string; id: string; idea?: string }>(project: string | undefined, board: string, saved: T): Promise<T | (T & Measured)> => (saved.kind === ItemKind.Frame && saved.idea === undefined ? { ...saved, ...(await measured(project, board, saved.id)) } : saved);

  const sizeTaken = (spec: ComponentSpec) => ({ width: spec.area?.w ?? HUG, height: spec.area?.h ?? HUG });

  const summary = (item: { name?: string; id: string; kind: string; x: number; y: number; w: number; h: number; author: string | null; source: string; content: string; idea?: string; now?: true; device?: Device }) => ({ id: item.id, name: item.name, kind: item.kind, x: item.x, y: item.y, w: item.w, h: item.h, author: item.author, file: item.source, ...(item.idea !== undefined && { idea: item.idea }), ...(item.now && { now: true }), ...(item.device && { device: item.device }), content: item.kind === ItemKind.Image ? undefined : item.content });

  return {
    feega_board_list: {
      description: `The boards of this project with their items. ${BOARD_INSTRUCTIONS}`,
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const listed = okOr(await boardAnswer(await rootOf(project), { op: 'list' }));

        return { frames: guideOfSupport(listed.frames), boards: (listed.boards ?? []).map((board) => ({ id: board.id, title: board.title, items: board.items.map(answerOf) })) };
      }
    },
    feega_board_read: {
      description: 'One board with the content of every item. Images are listed by file name, not inlined.',
      input: { board: BOARD, project: PROJECT },
      run: async ({ board, project }: { board: string; project?: string }) => {
        const found = (await ask(project, { op: 'list' })).boards?.find((one) => one.id === board);
        if (!found) {
          throw new Error('This board does not exist');
        }

        return { id: found.id, title: found.title, items: found.items.map(answerOf) };
      }
    },
    feega_board_create: {
      description: 'Create an empty board. The id comes from the title.',
      input: { title: z.string().describe('Name of the board'), project: PROJECT },
      run: async ({ title, project }: { title: string; project?: string }) => ({ board: { id: (await ask(project, { op: 'create', title })).board!.id, title } })
    },
    feega_board_start: {
      description: 'Make the first board of a project: three or four large posts with a moving picture in the colours of the project, then its colours, font and components. You choose the words and colours, Feega designs and lays it out. Call it once and add nothing else.',
      input: {
        title: z.string().describe('Name of the board'),
        name: z.string().describe('Name of the product, written as the app writes it'),
        logo: z.string().optional().describe('The square mark of the product, an .svg file of the project. Leave it out when there is none'),
        mood: z.nativeEnum(Mood).describe('Whether the app itself looks dark or light'),
        accent: z.string().describe('The one brand colour of the project, a CSS colour such as #d9480f'),
        posts: z.array(z.object({ title: z.string().describe('3 to 5 words taken from the real copy of the app, with its own upper and lower case, no claim of your own'), look: z.nativeEnum(Look).optional().describe(LOOKS) })).min(FEWEST_POSTS).max(MOST_POSTS).describe('Three or four posts, the strongest title first'),
        colours: z.array(z.object({ name: z.string(), value: z.string().describe('The CSS colour, such as #d9480f') })).min(1).describe('Up to 8 colours of the project'),
        font: z.string().describe('The CSS font-family of the project, such as Georgia, serif'),
        components: z.array(STARTER_COMPONENT).describe(`Up to ${MOST_COMPONENTS} components that look good on their own and fit in ${COMPONENT_SPACE.w} by ${COMPONENT_SPACE.h} pixels`),
        project: PROJECT
      },
      run: async ({ title, project, components, logo, ...pick }: StarterPick & { title: string; project?: string }, tell: Tell = () => undefined) => {
        const root = await rootOf(project);
        const inProject = (file: string): boolean => !relative(root, resolve(root, file)).startsWith('..') && existsSync(join(root, file));
        const mark = logo && inProject(logo) ? logoShape(await readFile(join(root, logo), 'utf8')) : null;
        const chosen: StarterPick = { ...pick, components: components.filter(({ file }) => inProject(file)), ...(mark && { logo: mark }) };
        const frames = (await ask(project, { op: 'list' })).frames;
        const live = drawsFrames(await readFile(join(root, 'package.json'), 'utf8').catch(() => null));
        const items = frames?.ok && live ? starterItems(chosen, frames.flavor) : starterPictures(chosen);
        const board = (await ask(project, { op: 'create', title })).board!.id;
        tell({ place: Place.Board, id: board, area: areaText(items), label: 'laying out the board' });
        for (const item of items) {
          await beat();
          const { item: added } = await ask(project, { op: 'add', board, item: { ...item, author: DEFAULT_AUTHOR, ...(item.kind === ItemKind.Image && { ext: 'svg' }) } });
          tell({ place: Place.Board, id: board, item: added!.id, label: 'laying out the board' });
        }
        await beat();
        tell({ place: Place.Board, id: board, label: 'laying out the board' });

        return { board: { id: board, title }, placed: items.map(({ name }) => name) };
      }
    },
    feega_board_item_add: {
      description: 'Add an item to a board. A link fetches its title and picture. The user sees it appear in the open board.',
      input: {
        board: BOARD,
        kind: KIND,
        content: z.string().optional().describe('Text, markdown, the https address of a link, or the source of a frame in the framework of the project'),
        file: z.string().optional().describe('For an image: a path inside the project'),
        x: z.number().optional(),
        y: z.number().optional(),
        w: z.number().optional(),
        h: z.number().optional(),
        nextTo: NEXT_TO,
        author: z.string().optional().describe(`Who adds it, shown to the team. Default ${DEFAULT_AUTHOR}`),
        name: z.string().optional().describe('The name shown in the layers tree and above a frame. Give every frame one, for example the poster title'),
        idea: z.string().optional().describe('For a frame: makes it a direction. The idea of this direction in one line, shown above it. Content may then be left out: the frame starts empty and named'),
        now: z.boolean().optional().describe('For a frame: the current state of the thing explored, kept beside the directions to compare with'),
        device: z.nativeEnum(Device).optional().describe('For a frame: the device Feega draws around it and the size it takes: phone, tablet, desktop or none'),
        project: PROJECT
      },
      run: async ({ board, kind, content, file, x, y, w, h, nextTo, author, name, idea, now, device, project }: { board: string; kind: ItemKind; content?: string; file?: string; x?: number; y?: number; w?: number; h?: number; nextTo?: string[]; author?: string; name?: string; idea?: string; now?: boolean; device?: Device; project?: string }) => {
        const image = kind === ItemKind.Image ? (file ? await imageOf(project, file) : problemOf({ ok: false, reason: 'An image needs file' })) : null;
        const startsEmpty = kind === ItemKind.Frame && idea !== undefined && !content;
        if (!image && !content && !startsEmpty) {
          throw new Error(`A ${kind} needs content`);
        }
        const body = image?.content ?? (startsEmpty ? '' : kind === ItemKind.Link ? linkContent(content!.startsWith('http') ? content! : `https://${content}`) : content!);
        const stated = kind === ItemKind.Frame && body !== '' ? sizeOfFrameSource(body) : null;
        const boxed = device ? DEVICE_SIZE[device] : null;
        idea !== undefined && void answer(`/boards/show?${new URLSearchParams({ board, open: '1' })}`, { project }).catch(() => undefined);
        const added = (await ask(project, { op: 'add', board, item: { kind, content: body, x, y, nextTo, w: w ?? stated?.w ?? boxed?.w, h: h ?? stated?.h ?? boxed?.h, author: author ?? DEFAULT_AUTHOR, ext: image?.ext, name, idea, now, device } })).item!;
        kind === ItemKind.Link && (await ask(project, { op: 'unfurl', board, id: added.id }).catch(() => undefined));

        return linked(board, await withFacts(project, board, summary((await ask(project, { op: 'list' })).boards!.find((one) => one.id === board)!.items.find((one) => one.id === added.id) ?? added)));
      }
    },
    feega_board_component_add: {
      description: 'Put one component of the app on a board, on its own with its variants side by side. Variant props stay in the board file; the app is not changed. The user sees it appear in the open board. width and height give the component an area of that many pixels, the real space its container and viewport have. A side you leave out hugs the component and is measured when the editor opens it; a component that fills its container gets a page size (1280 by 800) or a block width (480) there. The answer says the size it took: size.width and size.height are a number, or hug.',
      input: { board: BOARD, file: z.string().describe('Source file of the component, relative to the project, for example src/components/Button.tsx'), export: z.string().describe('Name of the export; empty for the default export'), variants: VARIANTS.optional(), width: z.number().optional().describe('Width of the area in pixels'), height: z.number().optional().describe('Height of the area in pixels'), x: z.number().optional(), y: z.number().optional(), name: z.string().optional(), project: PROJECT },
      run: async ({ board, file, export: exported, variants, width, height, x, y, name, project }: { board: string; file: string; export: string; variants?: Variant[]; width?: number; height?: number; x?: number; y?: number; name?: string; project?: string }) => {
        const spec = withArea(variants?.length ? withVariants(blankComponent(file, exported), variants) : blankComponent(file, exported), { w: width, h: height });
        const added = (await ask(project, { op: 'add', board, item: { kind: ItemKind.Component, content: serializeComponent(spec), x, y, w: spec.area?.w, h: spec.area?.h, author: DEFAULT_AUTHOR, name } })).item!;

        return { ...summary(added), size: sizeTaken(spec) };
      }
    },
    feega_board_component_set: {
      description: 'Replace the variants of a component on a board, or set its area: width and height in pixels, 0 gives that side back to hugging the component. Give only what changes. The answer says the size it took, like feega_board_component_add.',
      input: { board: BOARD, id: ITEM, variants: VARIANTS.optional(), width: z.number().optional(), height: z.number().optional(), project: PROJECT },
      run: async ({ board, id, variants, width, height, project }: { board: string; id: string; variants?: Variant[]; width?: number; height?: number; project?: string }) => {
        const item = (await ask(project, { op: 'list' })).boards?.find((one) => one.id === board)?.items.find((one) => one.id === id);
        const spec = item?.kind === ItemKind.Component ? parseComponent(item.content) : null;
        if (!spec) {
          throw new Error('This item is not a component');
        }
        const next = withArea(variants?.length ? withVariants(spec, variants) : spec, { w: width === HUG_SIDE ? null : width, h: height === HUG_SIDE ? null : height });
        const box = { ...(next.area?.w !== undefined && width !== undefined && { w: next.area.w }), ...(next.area?.h !== undefined && height !== undefined && { h: next.area.h }) };

        return { ...summary((await ask(project, { op: 'update', board, id, patch: { content: serializeComponent(next), ...box } })).item!), size: sizeTaken(next) };
      }
    },
    feega_board_item_update: {
      description: 'Change the content or the position of an item. Give only what changes.',
      input: { board: BOARD, id: ITEM, name: z.string().optional().describe('Rename the item'), content: z.string().optional(), x: z.number().optional(), y: z.number().optional(), w: z.number().optional(), h: z.number().optional(), project: PROJECT },
      run: async ({ board, id, project, ...patch }: { board: string; id: string; project?: string; content?: string; name?: string; x?: number; y?: number; w?: number; h?: number }) => {
        const saved = summary((await ask(project, { op: 'update', board, id, patch })).item!);

        return linked(board, patch.content === undefined ? saved : await withFacts(project, board, saved));
      }
    },
    feega_board_view_add: {
      description: 'Add an app view to a board: a page of the running app in a saved state (route, device, scroll, steps already done). The user sees the live app, replayed to that state. The answer lists steps that are held back: a step that submits a form or deletes, pays or cancels is never run by itself, the view stops before it until the user clicks Run it. A step whose element is not on the page when it replays is named on the view. Take a feega_board_screenshot to see the result.',
      input: {
        board: BOARD,
        route: z.string().describe('The page path, for example /pricing'),
        device: z.string().optional().describe(`${Object.keys(VIEW_DEVICES).join(', ')}. Default ${DEFAULT_DEVICE}`),
        scroll: SCROLL.optional(),
        steps: z.array(STEP).optional().describe('Done in order after the page loads, before the scroll'),
        name: z.string().optional().describe('The name shown in the layers tree'),
        x: z.number().optional(),
        y: z.number().optional(),
        nextTo: NEXT_TO,
        author: z.string().optional(),
        project: PROJECT
      },
      run: async ({ board, route, device = DEFAULT_DEVICE, scroll, steps = [], name, x, y, nextTo, author, project }: { board: string; route: string; device?: string; scroll?: number | { text: string }; steps?: StepInput[]; name?: string; x?: number; y?: number; nextTo?: string[]; author?: string; project?: string }) => {
        const box = boxOf(device);
        const state: ViewState = { ...blankView(route.startsWith('/') ? route : `/${route}`, device), scroll: scroll === undefined ? { top: 0, inner: [] } : scrollOf(scroll), steps: steps.map(stepOf) };
        const added = (await ask(project, { op: 'add', board, item: { kind: ItemKind.View, content: serializeView(state), x, y, nextTo, ...box, author: author ?? DEFAULT_AUTHOR, name } })).item!;

        return linked(board, viewAnswer((await ask(project, { op: 'list' })).boards!.find((one) => one.id === board)!.items.find((one) => one.id === added.id) ?? added));
      }
    },
    feega_board_view_update: {
      description: 'Change an app view: give only what changes. Steps and scroll replace the old ones. The answer lists the held-back steps like feega_board_view_add.',
      input: {
        board: BOARD,
        id: ITEM,
        route: z.string().optional(),
        device: z.string().optional().describe(Object.keys(VIEW_DEVICES).join(', ')),
        scroll: SCROLL.optional(),
        steps: z.array(STEP).optional().describe('Replaces all the steps'),
        name: z.string().optional(),
        project: PROJECT
      },
      run: async ({ board, id, route, device, scroll, steps, name, project }: { board: string; id: string; route?: string; device?: string; scroll?: number | { text: string }; steps?: StepInput[]; name?: string; project?: string }) => {
        const found = (await ask(project, { op: 'list' })).boards?.find((one) => one.id === board)?.items.find((one) => one.id === id);
        const old = found?.kind === ItemKind.View ? parseView(found.content) : null;
        if (!old) {
          throw new Error('This is not an app view of that board');
        }
        const state: ViewState = { route: route ? (route.startsWith('/') ? route : `/${route}`) : old.route, device: device ?? old.device, scroll: scroll === undefined ? old.scroll : scrollOf(scroll), steps: steps ? steps.map(stepOf) : old.steps };
        const box = device ? boxOf(device) : {};

        return viewAnswer((await ask(project, { op: 'update', board, id, patch: { content: serializeView(state), name, ...box } })).item!);
      }
    },
    feega_board_item_remove: {
      description: 'Remove items from a board, with their files.',
      input: { board: BOARD, ids: z.array(z.string()).describe('Item ids'), project: PROJECT },
      run: async ({ board, ids, project }: { board: string; ids: string[]; project?: string }) => (await ask(project, { op: 'remove', board, ids }), { removed: ids })
    },
    feega_board_check: {
      description: 'Facts measured in the rendered frames of a board, for every frame or only the ids you give: text below 24px at 1080px wide, text cut or outside the frame, low contrast, errors. Call it before you say a prototype is done, fix what matters and judge the rest. A frame that could not be measured says why.',
      input: { board: BOARD, ids: z.array(z.string()).optional().describe('Frame ids; default every frame of the board'), project: PROJECT },
      run: async ({ board, ids, project }: { board: string; ids?: string[]; project?: string }) => {
        const found = (await ask(project, { op: 'list' })).boards?.find((one) => one.id === board);
        if (!found) {
          throw new Error('This board does not exist');
        }
        const frames = found.items.filter((item) => item.kind === ItemKind.Frame && (!ids || ids.includes(item.id)));
        const checked = [];
        for (const frame of frames) {
          checked.push({ id: frame.id, name: frame.name, ...(await measured(project, board, frame.id)) });
        }

        return { checked };
      }
    },
    feega_board_screenshot: {
      description: 'A picture of a board, or of one item when you pass item, as the user sees it in the running Feega editor. The editor opens that board and brings the item into view. Needs Feega open in this project.',
      input: { board: BOARD, item: z.string().optional().describe('Item id to focus'), project: PROJECT },
      run: async ({ board, item, project }: { board: string; item?: string; project?: string }) => {
        await answer(`/boards/show?${new URLSearchParams({ board, ...(item && { item }), open: '1' })}`, { project });
        const { png, note } = await answer(`/canvas-shot?${canvasShotQuery({ target: CanvasTarget.Board, focus: item ? `${board}/${item}` : board })}`, { project });
        if (typeof png !== 'string') {
          throw new Error(typeof note === 'string' ? note : CAPTURE_FAILED);
        }

        return new Picture(png, typeof note === 'string' && note !== '' ? note : undefined);
      }
    }
  };
}
