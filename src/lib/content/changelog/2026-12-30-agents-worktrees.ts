import type { ChangelogEntry } from './index';

const entry: ChangelogEntry = {
  date: '2026-12-30',
  title: 'Agents and worktrees',
  items: [
    'An agent in its own copy now starts from your unsaved changes too',
    'A working agent keeps its folder and its chats when you open another worktree',
    'Clicking a chat in the worktrees panel opens its worktree again'
  ]
};

export default entry;
