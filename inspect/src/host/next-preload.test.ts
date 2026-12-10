import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Rule = { test: RegExp; exclude: RegExp };
type Config = { turbopack: { rules: Record<string, unknown> }; webpack: (config: { module: { rules: unknown[] } }, context: { dev: boolean }) => { module: { rules: unknown[] } } };

const { withSource } = createRequire(import.meta.url)('../../launcher/next-preload.cjs') as { withSource: (config: object, dir: string) => Config };

const webpackRule = (): Rule => {
  const out = withSource({}, '/app').webpack({ module: { rules: [] } }, { dev: true });
  return out.module.rules[0] as Rule;
};

describe('next preload', () => {
  it.each(['/app/src/app/page.js', '/app/src/pages/index.js', '/app/a/b.mjs', '/app/a/b.jsx', '/app/a/b.tsx'])('webpack loads %s', (file) => {
    expect(webpackRule().test.test(file)).toBe(true);
  });

  it('turbopack maps .js, .mjs, .jsx and .tsx', () => {
    expect(Object.keys(withSource({}, '/app').turbopack.rules).sort()).toEqual(['*.js', '*.jsx', '*.mjs', '*.tsx']);
  });
});
