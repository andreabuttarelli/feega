import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS_DIR } from '../agents/agent-def';
import type { Known } from '../welcome/origin';

type Basis = { root: string; figmaTokens: boolean | undefined };

export const knownOf = ({ root, figmaTokens }: Basis): Omit<Known, 'asked'> => ({ figmaTokens: figmaTokens === true, team: existsSync(join(root, AGENTS_DIR)) });
