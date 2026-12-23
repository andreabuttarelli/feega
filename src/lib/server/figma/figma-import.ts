import { readImportNodes } from './figma-read';
import { stylesOf } from './figma-styles';
import { tokensOfStyles, tokensOfVariables, type FigmaToken } from './figma-tokens';
import { FigmaPortError, type FigmaPort } from './port';

export enum ImportOutcome {
  Variables = 'variables',
  Styles = 'styles'
}

export const VARIABLES_NOTE = 'Variables need Figma Enterprise, imported styles.';

export type ImportedTokens = { tokens: FigmaToken[]; outcome: ImportOutcome; note?: string };

const NO_VARIABLES_STATUSES = new Set([400, 403]);

const keyOf = (token: FigmaToken) => `${token.name}|${token.mode ?? ''}`;

function merged(styles: FigmaToken[], variables: FigmaToken[]): FigmaToken[] {
  const byKey = new Map(styles.map((token) => [keyOf(token), token]));
  for (const token of variables) {
    byKey.set(keyOf(token), token);
  }

  return [...byKey.values()];
}

export async function importTokens(port: FigmaPort, orgId: string, fileKey: string): Promise<ImportedTokens> {
  const read = await readImportNodes(port, orgId, fileKey);
  const styles = tokensOfStyles(stylesOf(read.outline, { nodes: read.nodes }));

  try {
    const variables = tokensOfVariables(await port.localVariables(orgId, fileKey));

    return { tokens: merged(styles, variables), outcome: ImportOutcome.Variables };
  } catch (error) {
    if (error instanceof FigmaPortError && NO_VARIABLES_STATUSES.has(error.status)) {
      return { tokens: styles, outcome: ImportOutcome.Styles, note: VARIABLES_NOTE };
    }
    throw error;
  }
}
