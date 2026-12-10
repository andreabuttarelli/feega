import { basename, dirname, join, resolve } from 'node:path';
import { scaffoldProject, type ScaffoldPorts } from '../../cli/lib/scaffold/scaffold';
import { STACKS, Stack } from '../../cli/lib/scaffold/stacks';
import { TEMPLATE_LABELS, Template } from '../../cli/lib/scaffold/templates';
import type { Catalog } from '../../packages/library/src/catalog';

export const noAppMenu = (reason: string) => `${reason}\n  1. Open another folder\n  2. Make a new app here`;

export enum NoAppAction {
  OpenFolder = 'open-folder',
  NewApp = 'new-app',
  Leave = 'leave',
  Invalid = 'invalid'
}

const ACTIONS: Record<string, NoAppAction> = { '1': NoAppAction.OpenFolder, '2': NoAppAction.NewApp };

export const noAppAction = (answer: string): NoAppAction => (answer.trim() ? (ACTIONS[answer.trim()] ?? NoAppAction.Invalid) : NoAppAction.Leave);

export const notInList = (answer: string, count: number) => `"${answer.trim()}" is not in the list. Pick ${count > 1 ? `1–${count}` : '1'}`;

export function choiceAt<T extends string>(choices: T[], answer: string): T | null {
  const text = answer.trim();
  if (!text) {
    return choices[0];
  }

  return choices.find((choice, i) => text === choice || text === String(i + 1)) ?? null;
}

export type Opened = { root: string } | { reason: string };

export type NoAppIo = {
  ask: (question: string) => Promise<string>;
  say: (line: string) => void;
  ports: ScaffoldPorts;
  catalog: () => Promise<Catalog>;
  open: (dir: string) => Promise<Opened>;
};

const listing = (labels: string[]) => labels.map((label, i) => `  ${i + 1}. ${label}`).join('\n');

async function askChoice<T extends string>(io: NoAppIo, title: string, choices: T[], label: (choice: T) => string): Promise<T> {
  io.say(`${title}\n${listing(choices.map(label))}`);
  for (;;) {
    const answer = await io.ask(`${title} [1] `);
    const choice = choiceAt(choices, answer);
    if (choice) {
      return choice;
    }
    io.say(notInList(answer, choices.length));
  }
}

const inFolder = (ports: ScaffoldPorts, cwd: string): ScaffoldPorts => ({
  occupied: () => ports.occupied(join(cwd, 'package.json')),
  write: (_, files) => ports.write(cwd, files),
  install: (_, onLine) => ports.install(cwd, onLine)
});

async function makeApp(io: NoAppIo, cwd: string): Promise<string | null> {
  const stack = await askChoice(io, 'Framework', Object.values(Stack), (s) => STACKS[s].label);
  const template = await askChoice(io, 'Template', Object.values(Template), (t) => TEMPLATE_LABELS[t]);

  io.say('Setting up the app and installing dependencies…');
  const made = await scaffoldProject({ parent: dirname(cwd), name: basename(cwd), stack, template, catalog: await io.catalog() }, inFolder(io.ports, cwd), () => undefined);
  if (!made.ok) {
    io.say(made.reason);
    return null;
  }

  return cwd;
}

async function openFolder(io: NoAppIo, cwd: string): Promise<string | null> {
  for (;;) {
    const path = (await io.ask('Folder path: ')).trim();
    if (!path) {
      return null;
    }

    const opened = await io.open(resolve(cwd, path));
    if ('root' in opened) {
      return opened.root;
    }
    io.say(opened.reason);
  }
}

async function askAction(io: NoAppIo, reason: string): Promise<NoAppAction> {
  io.say(noAppMenu(reason));
  for (;;) {
    const answer = await io.ask('> ');
    const action = noAppAction(answer);
    if (action !== NoAppAction.Invalid) {
      return action;
    }
    io.say(notInList(answer, Object.keys(ACTIONS).length));
  }
}

export async function resolveNoApp(io: NoAppIo, cwd: string, reason: string): Promise<string | null> {
  const action = await askAction(io, reason);
  if (action === NoAppAction.OpenFolder) {
    return openFolder(io, cwd);
  }

  return action === NoAppAction.NewApp ? makeApp(io, cwd) : null;
}
