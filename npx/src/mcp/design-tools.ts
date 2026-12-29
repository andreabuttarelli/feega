import { z } from 'zod';
import { DesignKind } from '../../../inspect/src/host/design-data/types';
import { DESIGN_GUIDE } from '../../../inspect/src/host/design-data/guide';
import { Into } from '../../../inspect/src/host/design-data/apply';
import { Picture, type Tool } from './tools';

type Ask = (path: string, project: string | undefined, body: unknown) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');
const SOURCE = z.nativeEnum(DesignKind).describe('Where the design comes from');
const FILE = z.string().optional().describe('figma: the file link. penpot: the file link, or leave out for PENPOT_URL. pencil: path of the .pen file; leave out in outline to list the .pen files of the project');
const ID = z.string().describe('Item id from the outline');

const ITEM = z.object({
  id: z.string().describe('Item id from the outline, or component id from components'),
  into: z.nativeEnum(Into).describe('page: a new page at route. update: replace the page that exists at route. board: a frame on a board. component: a component of the project'),
  route: z.string().optional().describe('For page and update, such as /pricing'),
  board: z.string().optional().describe('For board: an existing board from the outline to add to, or the name of a new one. Items with the same name share one board'),
  name: z.string().optional().describe('Name of the screen; defaults to the item name'),
  use: z.string().optional().describe('For component: file of an existing project component to link instead of writing a new one'),
  also: z.array(z.string()).optional().describe('Ids of the other sizes of the same screen, such as its phone frame')
});

const TOKENS = z.object({
  add: z.union([z.literal('all'), z.array(z.string())]).optional().describe('Names of new tokens to write, or all new ones'),
  change: z.array(z.string()).optional().describe('Names of existing tokens whose value should change to the design one. The person is asked')
});

type Request = { project?: string; source: DesignKind; file?: string; id?: string };

export function designTools(ask: Ask): Record<string, Tool> {
  async function sent(op: string, { project, ...request }: { project?: string } & Record<string, unknown>): Promise<Record<string, unknown>> {
    const reply = await ask(`/designs?op=${op}`, project, request);
    if (typeof reply.error === 'string') {
      throw new Error(reply.error);
    }

    return reply;
  }

  const input = { project: PROJECT, source: SOURCE, file: FILE };

  return {
    feega_designs_outline: {
      description: `Every top level thing of a Figma, Penpot or Pencil file, including small loose ones: id, name, kind, size and what it holds. ${DESIGN_GUIDE}`,
      input,
      run: (request: Request) => sent('outline', request)
    },
    feega_designs_tree: {
      description: 'The layers inside one item of a design file.',
      input: { ...input, id: ID, depth: z.number().int().min(1).max(6).optional().describe('Levels to show, default 3') },
      run: (request: Request) => sent('tree', request)
    },
    feega_designs_components: {
      description: 'The components of a design file with their variants.',
      input,
      run: (request: Request) => sent('components', request)
    },
    feega_designs_tokens: {
      description: 'The colours, fonts, sizes, spacing and radius of a design file, with modes.',
      input,
      run: (request: Request) => sent('tokens', request)
    },
    feega_designs_picture: {
      description: 'A picture of one item, when the source can give one (Figma can; Penpot and Pencil cannot).',
      input: { ...input, id: ID },
      run: async (request: Request) => {
        const reply = await sent('picture', request);

        return typeof reply.png === 'string' ? new Picture(reply.png) : reply;
      }
    },
    feega_designs_apply: {
      description: 'Write the agreed import in one step, undone with one undo: items converted faithfully into new pages, updates of pages, boards or components, plus chosen tokens. Boards are the first choice; pages, components and tokens change the app and come second. Call it only after the person agreed to your proposal. Existing files are never replaced except by into "update" or tokens "change", and then the person is asked.',
      input: { ...input, items: z.array(ITEM).optional(), tokens: TOKENS.optional() },
      run: (request: Request) => sent('apply', request)
    }
  };
}
