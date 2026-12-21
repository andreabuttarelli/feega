import { readFile } from 'node:fs/promises';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import { z } from 'zod';
import { answer as boardAnswer, type Ask, type Reply } from '../../../packages/boards/src/files';
import { IMAGE_MIME, extOfImage, linkContent } from '../../../packages/boards/src/kinds';
import { sizeOfFrameSource } from '../../../packages/boards/src/frame';
import { ItemKind } from '../../../packages/boards/src/model';
import { CanvasTarget, canvasShotQuery } from '../../../inspect/src/agents/canvas-shot';
import { Picture, type Tool } from './tools';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');
const BOARD = z.string().describe('Board id, the folder name under .feega/boards');
const ITEM = z.string().describe('Item id, from feega_board_read');
const DEFAULT_AUTHOR = 'Agent';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const CAPTURE_FAILED = 'Feega could not capture the tab. Open the Feega panel and wait for the page to load.';

export const BOARD_INSTRUCTIONS = 'Boards are free canvases of text, images, links, docs and graphic frames, saved as files in .feega/boards/<board>/: board.json lists the items and each item has its own content file. Use these tools instead of writing those files by hand. Items land under the existing ones unless you give x and y. Positions are in canvas pixels and may be negative. A graphic frame (kind frame) is a fixed-size poster, post or card written as a React component: content is the whole .tsx file, a default export that renders one root element whose style states its pixel size as `width: <w>, height: <h>` (the frame takes that size). Style it with the project own tokens and fonts, for example var(--background), var(--foreground), var(--accent), var(--font-display), read from the project stylesheets first. Inline styles are fine, or write a <frame>.module.css next to the frame file in the board folder and import it. There are no breakpoints inside a frame. A poster is read at a glance: few words and large type, at least 28px for body text and 64px or more for the headline on a 1080px wide frame, with room around the text. Give each frame a name.';

const KIND = z.nativeEnum(ItemKind).describe('text, doc (markdown), link (content is the address), image (give file instead of content) or frame (content is a React .tsx file with a fixed pixel size)');

const problemOf = (reply: Reply): never => {
  throw new Error(reply.ok ? 'Unexpected reply' : reply.reason);
};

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

  const summary = (item: { name?: string; id: string; kind: string; x: number; y: number; w: number; h: number; author: string | null; source: string; content: string }) => ({ id: item.id, name: item.name, kind: item.kind, x: item.x, y: item.y, w: item.w, h: item.h, author: item.author, file: item.source, content: item.kind === ItemKind.Image ? undefined : item.content });

  return {
    feega_board_list: {
      description: `The boards of this project with their items. ${BOARD_INSTRUCTIONS}`,
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => ({ boards: (okOr(await boardAnswer(await rootOf(project), { op: 'list' })).boards ?? []).map((board) => ({ id: board.id, title: board.title, items: board.items.map(summary) })) })
    },
    feega_board_read: {
      description: 'One board with the content of every item. Images are listed by file name, not inlined.',
      input: { board: BOARD, project: PROJECT },
      run: async ({ board, project }: { board: string; project?: string }) => {
        const found = (await ask(project, { op: 'list' })).boards?.find((one) => one.id === board);
        if (!found) {
          throw new Error('This board does not exist');
        }

        return { id: found.id, title: found.title, items: found.items.map(summary) };
      }
    },
    feega_board_create: {
      description: 'Create an empty board. The id comes from the title.',
      input: { title: z.string().describe('Name of the board'), project: PROJECT },
      run: async ({ title, project }: { title: string; project?: string }) => ({ board: { id: (await ask(project, { op: 'create', title })).board!.id, title } })
    },
    feega_board_item_add: {
      description: 'Add an item to a board. A link fetches its title and picture. The user sees it appear in the open board.',
      input: {
        board: BOARD,
        kind: KIND,
        content: z.string().optional().describe('Text, markdown, the https address of a link, or the React source of a frame'),
        file: z.string().optional().describe('For an image: a path inside the project'),
        x: z.number().optional(),
        y: z.number().optional(),
        w: z.number().optional(),
        h: z.number().optional(),
        author: z.string().optional().describe(`Who adds it, shown to the team. Default ${DEFAULT_AUTHOR}`),
        name: z.string().optional().describe('The name shown in the layers tree and above a frame. Give every frame one, for example the poster title'),
        project: PROJECT
      },
      run: async ({ board, kind, content, file, x, y, w, h, author, name, project }: { board: string; kind: ItemKind; content?: string; file?: string; x?: number; y?: number; w?: number; h?: number; author?: string; name?: string; project?: string }) => {
        const image = kind === ItemKind.Image ? (file ? await imageOf(project, file) : problemOf({ ok: false, reason: 'An image needs file' })) : null;
        if (!image && !content) {
          throw new Error(`A ${kind} needs content`);
        }
        const body = image?.content ?? (kind === ItemKind.Link ? linkContent(content!.startsWith('http') ? content! : `https://${content}`) : content!);
        const stated = kind === ItemKind.Frame ? sizeOfFrameSource(body) : null;
        const added = (await ask(project, { op: 'add', board, item: { kind, content: body, x, y, w: w ?? stated?.w, h: h ?? stated?.h, author: author ?? DEFAULT_AUTHOR, ext: image?.ext, name } })).item!;
        kind === ItemKind.Link && (await ask(project, { op: 'unfurl', board, id: added.id }).catch(() => undefined));

        return summary((await ask(project, { op: 'list' })).boards!.find((one) => one.id === board)!.items.find((one) => one.id === added.id) ?? added);
      }
    },
    feega_board_item_update: {
      description: 'Change the content or the position of an item. Give only what changes.',
      input: { board: BOARD, id: ITEM, name: z.string().optional().describe('Rename the item'), content: z.string().optional(), x: z.number().optional(), y: z.number().optional(), w: z.number().optional(), h: z.number().optional(), project: PROJECT },
      run: async ({ board, id, project, ...patch }: { board: string; id: string; project?: string; content?: string; name?: string; x?: number; y?: number; w?: number; h?: number }) => summary((await ask(project, { op: 'update', board, id, patch })).item!)
    },
    feega_board_item_remove: {
      description: 'Remove items from a board, with their files.',
      input: { board: BOARD, ids: z.array(z.string()).describe('Item ids'), project: PROJECT },
      run: async ({ board, ids, project }: { board: string; ids: string[]; project?: string }) => (await ask(project, { op: 'remove', board, ids }), { removed: ids })
    },
    feega_board_screenshot: {
      description: 'A picture of a board, or of one item when you pass item, as the user sees it in the running Feega editor. The editor opens that board and brings the item into view. Needs Feega open in this project.',
      input: { board: BOARD, item: z.string().optional().describe('Item id to focus'), project: PROJECT },
      run: async ({ board, item, project }: { board: string; item?: string; project?: string }) => {
        await answer(`/boards/show?${new URLSearchParams({ board, ...(item && { item }) })}`, { project });
        const { png, note } = await answer(`/canvas-shot?${canvasShotQuery({ target: CanvasTarget.Board, focus: item ? `${board}/${item}` : board })}`, { project });
        if (typeof png !== 'string') {
          throw new Error(typeof note === 'string' ? note : CAPTURE_FAILED);
        }

        return new Picture(png);
      }
    }
  };
}
