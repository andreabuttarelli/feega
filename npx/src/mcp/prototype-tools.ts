import { z } from 'zod';
import { answer as boardAnswer, type Ask, type Reply } from '../../../packages/boards/src/files';
import { sourceOf } from '../../../packages/boards/src/frame-flavor';
import { BOARDS_DIR, ItemKind, type Board, type Item } from '../../../packages/boards/src/model';
import { DirectionState, SourceKind, prototypeOf, type Direction, type DirectionMark, type Prototype } from '../../../packages/boards/src/prototype';
import { blankView, parseView, serializeView } from '../../../packages/boards/src/view';
import { FILES_DIR, VARIANTS_DIR, createVariant, discardVariant, overridesOf, writeOverride } from '../../../packages/source-map/src/variants-store';
import { listProposals } from '../../../inspect/src/host/proposals/proposal-store';
import { boxOf, projectRoot, type Answer } from './board-tools';
import { offerVariant } from './proposal-tools';
import type { Tool } from './tools';

export enum DirectionKind {
  Page = 'page',
  Frame = 'frame'
}

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');
const PROTOTYPE = z.string().describe('Prototype id, from start or list');
const DIRECTION = z.string().describe('Direction id, from add or list');

const AUTHOR = 'Agent';
const NOW = 'Now';
const NOW_IDEA = 'The page as it is today';
const DEFAULT_DEVICE = 'desktop';
const NO_ROUTE = 'This prototype has no page. Give route, or add the direction with kind frame.';

export const PROTOTYPE_INSTRUCTIONS =
  'When the user wants ideas, options, mockups or a prototype of a page or a section, show them live and side by side with feega_prototype instead of describing them or changing the project. You decide how many directions and what each one is. Call start, add every direction first so the user sees what is coming, then write each one and call ready. To mix directions, read the files of both from list and add the mix as a new direction. Never apply a direction yourself: the user compares, chooses and brings it into the project.';

type In<T> = T & { project?: string };
type Added = In<{ prototype: string; name: string; idea: string; kind?: DirectionKind; route?: string; device?: string; w?: number; h?: number }>;
type At = In<{ prototype: string; direction: string }>;

const okOr = (reply: Reply): Extract<Reply, { ok: true }> => {
  if (!reply.ok) {
    throw new Error(reply.reason);
  }

  return reply;
};

const routed = (route: string): string => (route.startsWith('/') ? route : `/${route}`);

const linkOf = (board: string, id: string, name: string): string => `[${name}](feega:element/${board}/${id})`;

export function prototypeTools(answer: Answer, cwd: string): Record<string, Tool> {
  const rootOf = projectRoot(answer, cwd);

  const ask = async (root: string, request: Ask) => okOr(await boardAnswer(root, request));

  const boardsOf = async (root: string): Promise<Board[]> => (await ask(root, { op: 'list' })).boards ?? [];

  async function boardAt(root: string, id: string): Promise<Board> {
    const board = (await boardsOf(root)).find((one) => one.id === id);
    if (!board) {
      throw new Error(`no prototype ${id}`);
    }

    return board;
  }

  async function directionAt(root: string, { prototype, direction }: At): Promise<{ item: Item; found: Direction }> {
    const board = await boardAt(root, prototype);
    const found = prototypeOf(board)?.directions.find((one) => one.id === direction);
    if (!found || found.isNow) {
      throw new Error(`no direction ${direction} to write in ${prototype}`);
    }

    return { item: board.items.find((one) => one.id === direction)!, found };
  }

  const mark = (root: string, { prototype, direction }: At, patch: Partial<DirectionMark>) => ask(root, { op: 'update', board: prototype, id: direction, patch: { direction: patch } });

  const showBoard = (board: string, project?: string) => answer(`/boards/show?${new URLSearchParams({ board })}`, { project }).catch(() => undefined);

  async function addPage(root: string, board: Board, { name, idea, route, device }: Added): Promise<Item> {
    const now = board.items.map((one) => parseView(one.content)).find((view) => view !== null);
    const page = route ?? now?.route;
    if (!page) {
      throw new Error(NO_ROUTE);
    }
    const shown = device ?? now?.device ?? DEFAULT_DEVICE;
    const box = boxOf(shown);
    const variant = await createVariant(root, { name, routes: [routed(page)] });

    try {
      return (await place(root, board, { kind: ItemKind.View, content: serializeView({ ...blankView(routed(page), shown), variant: variant.id }), name, ...box }, idea)).item!;
    } catch (error) {
      await discardVariant(root, variant.id);
      throw error;
    }
  }

  async function addFrame(root: string, board: Board, { name, idea, w, h }: Added): Promise<Item> {
    const support = (await ask(root, { op: 'list' })).frames;
    if (!support?.ok) {
      throw new Error(support?.reason ?? 'Frames are not available here');
    }
    const size = { ...boxOf(DEFAULT_DEVICE), ...(w && { w }), ...(h && { h }) };

    return (await place(root, board, { kind: ItemKind.Frame, content: sourceOf(support.flavor, size), name, ...size }, idea)).item!;
  }

  function place(root: string, board: Board, item: { kind: ItemKind; content: string; name: string; w: number; h: number }, idea: string) {
    const beside = board.items.filter((one) => one.direction).map((one) => one.id);

    return ask(root, { op: 'add', board: board.id, item: { ...item, author: AUTHOR, direction: { idea, state: DirectionState.Empty }, ...(beside.length && { nextTo: beside }) } });
  }

  const DRAWS: Record<DirectionKind, (root: string, board: Board, input: Added) => Promise<Item>> = {
    [DirectionKind.Page]: addPage,
    [DirectionKind.Frame]: addFrame
  };

  async function filesOf(root: string, board: Board, direction: Direction): Promise<string[]> {
    if (direction.source.kind === SourceKind.Variant) {
      return (await overridesOf(root, direction.source.ref).catch(() => [])).map((file) => `${VARIANTS_DIR}/${direction.source.ref}/${FILES_DIR}/${file}`);
    }

    return direction.source.kind === SourceKind.Frame ? [`${BOARDS_DIR}/${board.id}/${board.items.find((one) => one.id === direction.id)!.source}`] : [];
  }

  async function listed(root: string, board: Board, prototype: Prototype) {
    const proposals = await listProposals(root);

    return {
      ...prototype,
      directions: await Promise.all(prototype.directions.map(async (one) => ({ ...one, files: await filesOf(root, board, one), decision: proposals.findLast((each) => each.ask === prototype.id && each.variant === one.source.ref)?.state })))
    };
  }

  return {
    feega_prototype_start: {
      description: `Start a prototype: a board that shows several live directions side by side, next to the page as it is now. ${PROTOTYPE_INSTRUCTIONS}`,
      input: {
        title: z.string().describe('What is being explored, e.g. "Pricing page ideas"'),
        route: z.string().optional().describe('The page the directions change; it is shown live as Now. Leave it out for something that does not exist yet'),
        device: z.string().optional().describe(`phone, tablet, laptop or desktop. Default ${DEFAULT_DEVICE}`),
        project: PROJECT
      },
      run: async ({ title, route, device = DEFAULT_DEVICE, project }: In<{ title: string; route?: string; device?: string }>) => {
        const box = boxOf(device);
        const root = await rootOf(project);
        const { id } = (await ask(root, { op: 'create', title })).board!;
        if (route) {
          await ask(root, { op: 'add', board: id, item: { kind: ItemKind.View, content: serializeView(blankView(routed(route), device)), name: NOW, author: AUTHOR, ...box, direction: { idea: NOW_IDEA, state: DirectionState.Ready, isNow: true } } });
        }
        await showBoard(id, project);

        return { prototype: id, title };
      }
    },
    feega_prototype_add: {
      description: 'Add an empty direction: the user sees its name and idea at once, before it is drawn. kind page (default) changes an existing page through a design variant, the real files stay untouched; it needs SvelteKit, Astro, React Router, Vite or Next. kind frame is a fixed-size drawing for something with no page yet.',
      input: {
        prototype: PROTOTYPE,
        name: z.string().describe('Short name, e.g. "Bold hero"'),
        idea: z.string().describe('One line: what this direction does differently and why'),
        kind: z.nativeEnum(DirectionKind).optional(),
        route: z.string().optional().describe('For a page. Default: the page of the prototype'),
        device: z.string().optional().describe('For a page. Default: the device of the prototype'),
        w: z.number().optional().describe('Frame width in pixels'),
        h: z.number().optional().describe('Frame height in pixels'),
        project: PROJECT
      },
      run: async (input: Added) => {
        const root = await rootOf(input.project);
        const added = await DRAWS[input.kind ?? DirectionKind.Page](root, await boardAt(root, input.prototype), input);

        return { direction: added.id, link: linkOf(input.prototype, added.id, input.name) };
      }
    },
    feega_prototype_write: {
      description: 'Draw a direction. For a page: the full new contents of one project file, once per file it changes. For a frame: the source of the frame, in the framework of the project, with the size it was added with. The user watches it change live.',
      input: { prototype: PROTOTYPE, direction: DIRECTION, file: z.string().optional().describe('For a page: project-relative path of the file'), content: z.string().describe('Full contents'), project: PROJECT },
      run: async ({ file, content, ...at }: At & { file?: string; content: string }) => {
        const root = await rootOf(at.project);
        const { found } = await directionAt(root, at);
        if (found.source.kind !== SourceKind.Variant) {
          await ask(root, { op: 'update', board: at.prototype, id: at.direction, patch: { content, direction: { state: DirectionState.Drawing } } });

          return { direction: at.direction };
        }
        if (!file) {
          throw new Error('A page direction needs file');
        }
        await writeOverride(root, found.source.ref, file, content);
        await mark(root, at, { state: DirectionState.Drawing });

        return { direction: at.direction, file };
      }
    },
    feega_prototype_ready: {
      description: 'Say a direction is finished. A page direction becomes a proposal the user can bring into the project and undo; nothing is applied until then.',
      input: { prototype: PROTOTYPE, direction: DIRECTION, agent: z.string().optional().describe('Your name, shown to the user'), project: PROJECT },
      run: async ({ agent = AUTHOR, ...at }: At & { agent?: string }) => {
        const root = await rootOf(at.project);
        const { found } = await directionAt(root, at);
        if (found.source.kind === SourceKind.Variant) {
          if ((await overridesOf(root, found.source.ref)).length === 0) {
            throw new Error('Nothing is written in this direction yet');
          }
          await offerVariant(root, { variant: found.source.ref, agent, line: found.idea || found.name, ask: at.prototype, name: found.name });
        }
        await mark(root, at, { state: DirectionState.Ready });

        return { direction: at.direction, link: linkOf(at.prototype, at.direction, found.name) };
      }
    },
    feega_prototype_broken: {
      description: 'Say a direction could not be drawn, so the user is not left waiting. Write it again to resume.',
      input: { prototype: PROTOTYPE, direction: DIRECTION, reason: z.string().describe('One line the user understands'), project: PROJECT },
      run: async ({ reason, ...at }: At & { reason: string }) => {
        const root = await rootOf(at.project);
        await directionAt(root, at);
        await mark(root, at, { state: DirectionState.Broken, reason });

        return { direction: at.direction };
      }
    },
    feega_prototype_list: {
      description: 'The prototypes of this project: every direction with its idea, state, the files that draw it (read them to mix two) and what the user decided.',
      input: { prototype: PROTOTYPE.optional(), project: PROJECT },
      run: async ({ prototype, project }: In<{ prototype?: string }>) => {
        const root = await rootOf(project);
        const boards = (await boardsOf(root)).filter((one) => prototype === undefined || one.id === prototype);
        const found = boards.flatMap((board) => {
          const read = prototypeOf(board);

          return read ? [listed(root, board, read)] : [];
        });

        return { prototypes: await Promise.all(found) };
      }
    }
  };
}
