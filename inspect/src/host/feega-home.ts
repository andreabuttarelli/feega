import { homedir } from 'node:os';

export const FEEGA_HOME_ENV = 'FEEGA_HOME';

export const feegaHome = (env: NodeJS.ProcessEnv = process.env): string => env[FEEGA_HOME_ENV] || homedir();
