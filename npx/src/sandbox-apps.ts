import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appOf, type Framework } from '../../packages/dev-run/src/run-plan';
import { appsLineOf, type AppChoice } from '../../packages/share-protocol/src/apps';

const APP_ENV = 'FEEGA_APP';
const APP_FILE_ENV = 'FEEGA_CHOICE_FILE';
const APP_HINT_ENV = 'FEEGA_APP_HINT';

type Found = { dir: string; framework: Framework };

export const startAppOf = (env: NodeJS.ProcessEnv): string | null => appOf(env[APP_ENV] ?? '');

const choiceIn = (file: string | undefined): string => (file && existsSync(file) ? readFileSync(file, 'utf8').trim() : '');

export function arrivedApp(env: NodeJS.ProcessEnv, root: string): string | null {
  if (env[APP_ENV]) {
    return startAppOf(env);
  }

  const chosen = appOf(choiceIn(env[APP_FILE_ENV]));
  if (chosen) {
    return chosen;
  }

  const hinted = appOf(env[APP_HINT_ENV] ?? '');

  return hinted && existsSync(join(root, hinted, 'package.json')) ? hinted : null;
}

export function rememberApp(env: NodeJS.ProcessEnv, app: string): void {
  const file = env[APP_FILE_ENV];
  if (!file) {
    return;
  }

  writeFileSync(file, app ? `${app}\n` : '');
}

export function sandboxChooser(say: (line: string) => void, found: (workspace: string) => Promise<Found[]>) {
  return async (apps: string[], workspace: string): Promise<string | null> => {
    const listed: AppChoice[] = (await found(workspace)).filter(({ dir }) => apps.includes(dir));
    say(appsLineOf(listed));

    return null;
  };
}
