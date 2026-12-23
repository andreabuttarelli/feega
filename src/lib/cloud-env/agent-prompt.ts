const NAME_CHARS = 80;

const plainName = (name: string): string => name.replace(/["\\\s]+/g, ' ').trim().slice(0, NAME_CHARS);

const filePrompt = (projectName: string): string =>
  `Feega says the site "${plainName(projectName)}" is missing its env keys. ` +
  'Find this project\'s folder on my computer. Check that an env file (.env or .env.local) exists there, without opening it. ' +
  'Then show it in the file manager (macOS: open -R <path>, Windows: explorer /select,<path>, Linux: xdg-open <folder>) ' +
  'and tell me to drag it into Feega. Do not read, print or copy its contents.';

const sendPrompt = (projectName: string, code: string): string =>
  `Feega says the site "${plainName(projectName)}" is missing its env keys. ` +
  `Run npx feega keys send --code ${code} in this project's folder on my computer. It sends only the keys the site needs and prints names, never values. ` +
  'Do not read, print or copy the contents of any env file. ' +
  'If it says secret keys were left out, tell me which and ask me before running it again with --include NAME.';

export const agentPrompt = (projectName: string, code: string | null = null): string => (code ? sendPrompt(projectName, code) : filePrompt(projectName));
