import { describe, expect, it } from 'vitest';
import { hearFolderDrops } from './folder-drop';

const entry = (path: string, directory: boolean) => ({ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: directory }), getAsFile: () => ({ path }) as unknown as File });

const window = () => {
  const heard: { type: string; handle: (event: unknown) => void }[] = [];
  const opened: string[][] = [];
  const opensFolder = hearFolderDrops({ addEventListener: (type: string, handle: (event: unknown) => void) => void heard.push({ type, handle }) } as never, {
    pathOf: (file) => (file as unknown as { path: string }).path,
    open: (paths) => void opened.push(paths)
  });
  const fire = (type: string, items: ReturnType<typeof entry>[], isTrusted = true) => {
    let prevented = false;
    const event = { isTrusted, preventDefault: () => (prevented = true), dataTransfer: { types: ['Files'], items } };
    heard.filter((one) => one.type === type).forEach((one) => one.handle(event));

    return prevented;
  };

  return { fire, opened, opensFolder };
};

describe('a folder dropped on an Electron window', () => {
  it('asks to open the folders and leaves the files to the page', () => {
    const { fire, opened, opensFolder } = window();

    fire('drop', [entry('/shop', true), entry('/pics/a.png', false), entry('/blog', true)]);

    expect(opened).toEqual([['/shop', '/blog']]);
    expect(opensFolder({ path: '/shop' } as unknown as File)).toBe(true);
    expect(opensFolder({ path: '/pics/a.png' } as unknown as File)).toBe(false);
  });

  it('ignores a drop the page made up', () => {
    const { fire, opened } = window();

    fire('drop', [entry('/shop', true)], false);

    expect(opened).toEqual([]);
  });

  it('is accepted anywhere, so it never replaces the page', () => {
    const { fire } = window();

    expect(fire('dragover', [])).toBe(true);
    expect(fire('drop', [])).toBe(true);
  });
});
