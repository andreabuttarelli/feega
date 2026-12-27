import type { ChangelogEntry } from './index';

const entry: ChangelogEntry = {
  date: '2026-12-25',
  title: 'App flows open right away',
  items: ['Page pictures in app flows are taken once and kept, even after a restart.', 'A page picture waits for the page to load, and never keeps a server error.']
};

export default entry;
