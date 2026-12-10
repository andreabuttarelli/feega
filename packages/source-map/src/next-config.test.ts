import { describe, expect, it } from 'vitest';
import { withFeegaSource } from './next.ts';

type Rule = { test: RegExp; exclude: RegExp };

const webpackRule = (): Rule => {
  const config = { entry: async () => ({}), module: { rules: [] as unknown[] } };
  withFeegaSource().webpack!(config, { dev: true, isServer: false, dir: '/app' });
  return config.module.rules[0] as Rule;
};

describe('withFeegaSource rule', () => {
  it.each(['/app/src/app/page.js', '/app/src/pages/index.js', '/app/a/b.jsx', '/app/a/b.tsx', '/app/a/b.mjs'])('loads %s', (file) => {
    expect(webpackRule().test.test(file)).toBe(true);
  });

  it('skips styles and node_modules', () => {
    expect(webpackRule().test.test('/app/a/b.css')).toBe(false);
    expect(webpackRule().exclude.test('/app/node_modules/x/y.js')).toBe(true);
  });
});
