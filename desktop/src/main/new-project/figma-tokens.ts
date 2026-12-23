import type { FigmaApi, ImportedTokens } from '../../../../inspect/src/host/figma-import';

const NOT_CONNECTED = 'not_connected';

export type FigmaTokensDeps = { api: FigmaApi; openExternal: (url: string) => unknown };

export const figmaTokens =
  ({ api, openExternal }: FigmaTokensDeps) =>
  async (file: string): Promise<ImportedTokens> => {
    try {
      return await api.tokens(file);
    } catch (error) {
      if ((error as Error).message === NOT_CONNECTED) {
        openExternal((await api.connect()).redirectUrl);
      }

      throw error;
    }
  };
