const NAME_CHARS = 80;

const plainName = (name: string): string => name.replace(/["\\\s]+/g, ' ').trim().slice(0, NAME_CHARS);

export const agentPrompt = (projectName: string): string =>
  `Feega says the site "${plainName(projectName)}" is missing its env keys. ` +
  'Find this project\'s folder on my computer. Check that an env file (.env or .env.local) exists there, without opening it. ' +
  'Then show it in the file manager (macOS: open -R <path>, Windows: explorer /select,<path>, Linux: xdg-open <folder>) ' +
  'and tell me to drag it into Feega. Do not read, print or copy its contents.';
