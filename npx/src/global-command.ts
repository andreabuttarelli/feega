import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { feegaHome } from '../../inspect/src/host/feega-home';

export enum Install {
  Unasked = 'unasked',
  Declined = 'declined',
  Installed = 'installed'
}

export type InstallStore = { read: () => Install; write: (value: Install) => void };

export type OfferDeps = {
  interactive: boolean;
  store: InstallStore;
  ask: (question: string) => Promise<string>;
  install: () => Promise<boolean>;
  say: (line: string) => void;
};

export const GLOBAL_COMMAND = 'feega';
export const NPX_COMMAND = 'npx feega';
export const INSTALL_COMMAND = 'npm i -g feega';
export const QUESTION = `Do you want us to install the \`feega\` command on this computer? It runs \`${INSTALL_COMMAND}\`. [y/N] `;

const STORE_FILE = join('.feega', 'command.json');
const AFFIRMATIVE = ['y', 'yes'];
const WINDOWS_SUFFIXES = ['', '.cmd', '.exe'];

export const fileInstallStore = (path: string = join(feegaHome(), STORE_FILE)): InstallStore => ({
  read: () => {
    try {
      const stored = JSON.parse(readFileSync(path, 'utf8')).install;
      return Object.values(Install).includes(stored) ? stored : Install.Unasked;
    } catch {
      return Install.Unasked;
    }
  },
  write: (value) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ install: value }));
  }
});

export function onPath(pathVar: string | undefined, exists: (path: string) => boolean = existsSync): boolean {
  const folders = (pathVar ?? '').split(delimiter).filter(Boolean);

  return folders.some((folder) => WINDOWS_SUFFIXES.some((suffix) => exists(`${folder}/${GLOBAL_COMMAND}${suffix}`)));
}

export const commandOf = (install: Install, found: boolean): string => (install === Install.Installed || found ? GLOBAL_COMMAND : NPX_COMMAND);

export async function offerGlobal({ interactive, store, ask, install, say }: OfferDeps): Promise<Install> {
  const known = store.read();
  if (!interactive || known !== Install.Unasked) {
    return known;
  }

  const answer = (await ask(QUESTION)).trim().toLowerCase();
  const done = AFFIRMATIVE.includes(answer) && (await install());
  const result = done ? Install.Installed : Install.Declined;
  store.write(result);

  say(done ? `feega: installed. Run \`${GLOBAL_COMMAND}\` from now on.` : `feega: to install the command later, run \`${INSTALL_COMMAND}\`.`);

  return result;
}
