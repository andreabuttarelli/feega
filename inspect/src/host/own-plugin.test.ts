import { describe, expect, it } from 'vitest';
// @ts-expect-error plain module of the launcher
import { withoutProjectPlugin } from '../../launcher/own-plugin.mjs';

const named = (name: string) => ({ name });

describe('withoutProjectPlugin', () => {
  it('drops the plugin the project installed so two bridges never run', async () => {
    const kept = await withoutProjectPlugin([named('feega-source-map'), named('react')]);

    expect(kept).toEqual([named('react')]);
  });

  it('reaches plugins nested in arrays and promises', async () => {
    const kept = await withoutProjectPlugin([[named('feega-source-map')], Promise.resolve([named('vue')]), false, null]);

    expect(kept).toEqual([named('vue')]);
  });

  it('keeps a project without plugins', async () => {
    expect(await withoutProjectPlugin(undefined)).toEqual([]);
  });
});
