import { optedOut } from './usage';

export const starPromptAllowed = (env: NodeJS.ProcessEnv): boolean => !optedOut(env) && env.CI === undefined;
