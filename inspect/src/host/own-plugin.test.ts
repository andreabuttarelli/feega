import { describe, expect, it } from 'vitest';
// @ts-expect-error plain module of the launcher
import { dropProjectPlugin } from '../../launcher/own-plugin.mjs';

const named = (name: string) => ({ name });

const editor = named('feega-source-map');

const resolve = (plugins: { name: string }[]) => {
  dropProjectPlugin(editor).configResolved({ plugins });

  return plugins;
};

describe('dropProjectPlugin', () => {
  it('drops the bridge the project installed so two bridges never run', () => {
    const project = named('feega-source-map');

    expect(resolve([named('react'), project, editor, named('vue')])).toEqual([named('react'), editor, named('vue')]);
    expect(resolve([project, editor])).toEqual([editor]);
  });

  it('keeps the editor own bridge though it carries the same name', () => {
    expect(resolve([editor, named('react')])).toEqual([editor, named('react')]);
  });

  it('keeps a project without the bridge', () => {
    expect(resolve([named('react')])).toEqual([named('react')]);
  });
});
