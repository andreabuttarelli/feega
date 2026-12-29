import { z } from 'zod';
import { tokensOfPenpot } from '@feega/live-edit/penpot-tokens';
import { readPenpot, type PenpotReadDeps } from '../../../inspect/src/host/penpot/read-file';
import { boardOf, boardsOf } from '../../../inspect/src/host/penpot/file-outline';
import type { Tool } from './tools';

export type PenpotToolsDeps = PenpotReadDeps;

const URL_INPUT = z.string().optional().describe('Penpot file link (workspace or view, with file-id); defaults to PENPOT_URL from .env');

export function penpotTools({ credentials, read }: PenpotToolsDeps): Record<string, Tool> {
  const fileOf = (url?: string): Promise<unknown> => readPenpot({ credentials, read }, url);

  return {
    feega_penpot_file: {
      description: 'The pages of a Penpot file and the boards of each page, with id and name. Reads only. Needs PENPOT_TOKEN in .env or a token saved by Import from Penpot; no Feega sign-in.',
      input: { url: URL_INPUT },
      run: async ({ url }: { url?: string }) => boardsOf(await fileOf(url))
    },
    feega_penpot_board: {
      description: 'The shape tree of one Penpot board: type, name, position and size, layout, fills, strokes, radius, text and font, component instances. Reads only.',
      input: { url: URL_INPUT, board: z.string().describe('Board id from feega_penpot_file') },
      run: async ({ url, board }: { url?: string; board: string }) => {
        const found = boardOf(await fileOf(url), board);
        if (!found) {
          throw new Error(`The Penpot file has no board ${board}. List the boards with feega_penpot_file.`);
        }

        return found;
      }
    },
    feega_penpot_tokens: {
      description: 'The design tokens of a Penpot file as CSS variables, with their modes, as Import from Penpot reads them. Reads only.',
      input: { url: URL_INPUT },
      run: async ({ url }: { url?: string }) => tokensOfPenpot(await fileOf(url))
    }
  };
}
