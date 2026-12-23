import { z } from 'zod';
import { tokensOfPenpot } from '@feega/live-edit/penpot-tokens';
import { PenpotError, PenpotFailure, penpotLinkOf, type PenpotLink } from '../../../inspect/src/host/penpot/client';
import { Release, type PenpotCredentials } from '../../../inspect/src/host/penpot/credentials';
import { boardOf, boardsOf } from '../../../inspect/src/host/penpot/file-outline';
import { INSECURE_TEXT, TEXT_OF_FAILURE } from '../../../inspect/src/host/penpot/penpot-import';
import type { Tool } from './tools';

export type PenpotToolsDeps = { credentials: PenpotCredentials; read: (link: PenpotLink, key: string) => Promise<unknown> };

const NO_LINK = 'Give the url of a Penpot file, or set PENPOT_URL in the .env of the project to a file link.';
const NO_TOKEN = 'No Penpot access token for this instance. Set PENPOT_TOKEN in the .env of the project, or add a token in Import from Penpot in Feega.';

const refusalOf = (base: string): Record<Exclude<Release, Release.Allowed>, string> => ({
  [Release.Insecure]: INSECURE_TEXT,
  [Release.NeedsConfirm]: `${base} is not confirmed for the Penpot token. Open Import from Penpot in Feega once and confirm it; tools never ask.`
});

const URL_INPUT = z.string().optional().describe('Penpot file link (workspace or view, with file-id); defaults to PENPOT_URL from .env');

export function penpotTools({ credentials, read }: PenpotToolsDeps): Record<string, Tool> {
  async function fileOf(url?: string): Promise<unknown> {
    const link = penpotLinkOf(url ?? (await credentials.env()).file ?? '');
    if (!link) {
      throw new Error(NO_LINK);
    }

    const chosen = await credentials.keyFor(link.base);
    if (!chosen) {
      throw new Error(NO_TOKEN);
    }

    const release = credentials.release(link.base, chosen);
    if (release !== Release.Allowed) {
      throw new Error(refusalOf(link.base)[release]);
    }

    return read(link, chosen.key).catch((error: unknown) => {
      throw new Error(TEXT_OF_FAILURE[error instanceof PenpotError ? error.failure : PenpotFailure.Unreachable]);
    });
  }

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
