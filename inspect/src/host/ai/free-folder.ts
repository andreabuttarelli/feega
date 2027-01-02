import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const FREE_FOLDER = 'Feega';

export const freeFolder = (home: string): string => join(home, FREE_FOLDER);

export const makeFreeFolder = (home: string): string => {
  const folder = freeFolder(home);
  mkdirSync(folder, { recursive: true });

  return folder;
};

export const CLOUD_FREE_NOTE = [
  'This chat belongs to no project. The person started it without choosing one, so just answer unless the work needs files.',
  'This folder is empty and only for files made in these chats. Give anything new its own folder inside it.',
  'You cannot see the projects of the person from here. When the work belongs to one of them, say so and ask the person to pick that project for the chat.'
].join('\n');

export const FREE_NOTE = [
  'This chat belongs to no project. The person started it without choosing one, so just answer unless the work needs files.',
  'Your folder is only for files made in this chat. Give anything new its own folder inside it.',
  'When the work belongs to one of the projects of the person, list them with feega_other_projects, look inside the right one, and change it through feega_worktree with its name.',
  'If two projects fit, ask which one before touching either.',
  'After a change, say what changed and that it waits for their yes in Feega. Leave out worktrees, branches and folders.'
].join('\n');
