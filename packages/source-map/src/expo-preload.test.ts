import { describe, expect, it } from 'vitest';
import { isExpoTransformer, withFeegaPlugin } from './expo-preload.ts';

const PLUGIN = '/launcher/expo-babel.cjs';
const ROOT = '/work/app';

type Args = { filename: string; src: string; options: { projectRoot: string; dev: boolean; platform: string }; plugins?: unknown[] };

const args = (plugins?: unknown[]): Args => ({ filename: `${ROOT}/app/index.tsx`, src: '', options: { projectRoot: ROOT, dev: true, platform: 'web' }, plugins });

function transformer() {
  const seen: Args[] = [];

  return {
    seen,
    module: {
      transform: (given: Args) => (seen.push(given), { ast: null }),
      getCacheKey: (options: unknown) => `expo:${JSON.stringify(options)}`,
      isDefaultConfig: () => true
    }
  };
}

describe('withFeegaPlugin', () => {
  it('hands the plugin to Babel after the plugins Metro gave, with the project root', () => {
    const { module, seen } = transformer();
    const metroPlugin = () => undefined;

    withFeegaPlugin(module, PLUGIN).transform(args([metroPlugin]));

    expect(seen[0].plugins).toEqual([metroPlugin, [PLUGIN, { root: ROOT }]]);
  });

  it('adds the plugin when Metro gave none', () => {
    const { module, seen } = transformer();

    withFeegaPlugin(module, PLUGIN).transform(args());

    expect(seen[0].plugins).toEqual([[PLUGIN, { root: ROOT }]]);
  });

  it('gives a cache key of its own, so stamped output never mixes with unstamped output', () => {
    const { module } = transformer();

    expect(withFeegaPlugin(module, PLUGIN).getCacheKey({ projectRoot: ROOT })).toBe(`feega-source:expo:${JSON.stringify({ projectRoot: ROOT })}`);
  });

  it('keeps every other export of the transformer', () => {
    const { module } = transformer();

    expect(withFeegaPlugin(module, PLUGIN).isDefaultConfig()).toBe(true);
  });
});

describe('isExpoTransformer', () => {
  it.each([
    ['/work/app/node_modules/@expo/metro-config/build/babel-transformer.js', true],
    ['C:\\work\\app\\node_modules\\@expo\\metro-config\\build\\babel-transformer.js', true],
    ['/work/app/node_modules/@expo/metro-config/build/babel-core.js', false],
    ['/work/app/transformer.js', false]
  ])('%s', (file, expected) => {
    expect(isExpoTransformer(file)).toBe(expected);
  });
});
