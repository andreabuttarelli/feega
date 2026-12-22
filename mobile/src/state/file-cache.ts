import type { FileView } from '../transport/types';

export class FileCache {
  private shown = new Map<string, FileView>();
  private coming = new Map<string, Promise<FileView>>();

  async get(chat: string, path: string, load: () => Promise<FileView>): Promise<FileView> {
    const key = `${chat}\n${path}`;
    const known = this.shown.get(key);
    if (known) {
      return known;
    }

    const underway = this.coming.get(key) ?? load();
    this.coming.set(key, underway);

    try {
      const view = await underway;
      view.ok && this.shown.set(key, view);

      return view;
    } finally {
      this.coming.delete(key);
    }
  }
}

export const files = new FileCache();
