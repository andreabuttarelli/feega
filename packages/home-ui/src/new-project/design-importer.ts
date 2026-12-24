import type { ImportToken } from '../../../live-edit/src/import-kinds';
import { figmaImporter } from './figma-look';
import { ImportFailure, ImportProblem, Source, type DesignImporter } from './model';

export type DesignRead = { kind: 'read'; tokens: ImportToken[] } | { kind: 'problem'; problem: ImportProblem };

const NO_OUTCOME = '';

export const designImporter = (read: (link: string) => Promise<DesignRead>): DesignImporter => {
  const figma = figmaImporter({
    tokens: async (link) => {
      const answer = await read(link);
      if (answer.kind === 'problem') {
        throw new ImportFailure(answer.problem);
      }

      return { tokens: answer.tokens, outcome: NO_OUTCOME };
    }
  });

  return {
    read: async (source, link, request) => {
      if (source !== Source.Figma) {
        throw new ImportFailure(ImportProblem.Unsupported);
      }

      return figma.read(source, link, request);
    }
  };
};
