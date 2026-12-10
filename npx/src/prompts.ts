import { appListing, type AppChoice } from '../../inspect/src/host/app-root';
import { notInList } from './no-app';

export enum Terminal {
  Tty = 'tty',
  None = 'none'
}

export type PromptIo = { terminal: Terminal; say: (line: string) => void; ask: (question: string) => Promise<string> };

async function pickFrom<T>(io: PromptIo, question: string, choices: T[], named: (choice: T) => string): Promise<T | null> {
  for (;;) {
    const answer = (await io.ask(question)).trim();
    if (!answer) {
      return null;
    }

    const found = choices.find((choice, i) => answer === named(choice) || answer === String(i + 1));
    if (found !== undefined) {
      return found;
    }
    io.say(notInList(answer, choices.length));
  }
}

export async function askApp(io: PromptIo, apps: AppChoice[]): Promise<string | null> {
  if (io.terminal === Terminal.None) {
    io.say(`feega: several apps here. Open one with:\n${appListing(apps.map((a) => a.label))}`);
    return null;
  }

  apps.forEach((app, i) => io.say(`  ${i + 1}) ${app.label}`));
  const picked = await pickFrom(io, 'feega: which app? (number) ', apps, (app) => app.label);

  return picked?.app ?? null;
}

export async function askScript(io: PromptIo, scripts: string[], app: string): Promise<string | null> {
  if (io.terminal === Terminal.None) {
    return null;
  }
  if (!scripts.length) {
    return (await io.ask(`feega: ${app} has no dev script. Command that starts the app? `)).trim() || null;
  }

  io.say(`feega: ${app} has no dev script. Which one starts the app?`);
  scripts.forEach((script, i) => io.say(`  ${i + 1}) ${script}`));

  return pickFrom(io, 'feega: script? (number) ', scripts, (script) => script);
}
