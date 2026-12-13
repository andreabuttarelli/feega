import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_PATHS } from './paths';
import { llmsFullTxt } from './llms';
import { redirect } from './redirect-rules';
import { isGone } from './gone/gone';

const BLOG_URL = 'https://blog.feega.app/';
const PERMANENT = 301;

const OLD_URLS: [string, string][] = [
  ['/blog', '/alternatives'],
  ['/blog/how-the-canvas-got-fast', `${BLOG_URL}posts/how-the-canvas-got-fast/`],
  ['/blog/an-unknown-post', BLOG_URL],
  ['/blog/feega-vs-an-unknown-tool', '/alternatives'],
  ['/blog/feega-vs-figma', '/alternatives/figma'],
  ['/compare', '/alternatives'],
  ['/compare/figma', '/alternatives/figma'],
  ['/compare/canva', '/alternatives'],
  ['/compare/rive', '/alternatives']
];

const OLD_PRODUCT_URLS: [string, string][] = [
  ['/design-in-your-codebase', '/'],
  ['/guides', '/alternatives'],
  ['/guides/can-claude-code-make-videos', '/alternatives'],
  ['/guides/launch-video-with-claude-code', '/alternatives'],
  ['/guides/animate-ui-with-ai-agent', '/alternatives']
];

describe('the old video product URLs', () => {
  it.each(OLD_PRODUCT_URLS)('%s → %s, permanently', (from, to) => {
    expect(redirect(from)).toEqual({ to, status: PERMANENT });
  });

  it.each(OLD_PRODUCT_URLS)('%s lands in one hop', (from) => {
    expect(redirect(redirect(from)!.to)).toBeUndefined();
  });
});

const RETIRED_PATHS = ['/spotify-canvas-maker', '/claymation-ai', '/paper-cutout-animation', '/ai-node-editor', '/work/pulse', '/work/rift-studio'];

describe('the retired video product pages', () => {
  it.each(RETIRED_PATHS)('%s is gone, not redirected', (path) => {
    expect(redirect(path)).toBeUndefined();
    expect(isGone(path.slice(1))).toBe(true);
  });
});

const ALTERNATIVE_AGENT_SLUGS = ['lovable', 'framer'].flatMap((tool) => ['claude-code', 'codex', 'cursor'].map((agent) => `${tool}-alternative-for-${agent}`));

describe('the root alternative landings folded into /alternatives', () => {
  it.each(ALTERNATIVE_AGENT_SLUGS)('/%s → /alternatives/%s, permanently, in one hop', (slug) => {
    expect(redirect(`/${slug}`)).toEqual({ to: `/alternatives/${slug}`, status: PERMANENT });
    expect(redirect(`/alternatives/${slug}`)).toBeUndefined();
  });
});

const FOLDED_PLUGINS = ['lucide-icons', 'phosphor-icons', 'heroicons', 'brand-logos'];

describe('the icon plugins folded into one page', () => {
  it.each(FOLDED_PLUGINS)('/plugins/%s → /plugins/icons#%s, permanently, in one hop', (id) => {
    expect(redirect(`/plugins/${id}`)).toEqual({ to: `/plugins/icons#${id}`, status: PERMANENT });
    expect(redirect('/plugins/icons')).toBeUndefined();
  });

  it('leaves the other plugins alone', () => {
    expect(redirect('/plugins/mesh-gradient')).toBeUndefined();
  });
});

describe('the old /blog URLs', () => {
  it.each(OLD_URLS)('%s → %s, permanently', (from, to) => {
    expect(redirect(from)).toEqual({ to, status: PERMANENT });
  });

  it.each(OLD_URLS)('%s lands in one hop', (from) => {
    const target = redirect(from)!.to;
    expect(target.startsWith('/') ? redirect(target) : undefined).toBeUndefined();
  });
});

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sourceFiles(join(dir, e.name)) : /\.(ts|svelte|json|html)$/.test(e.name) && !e.name.endsWith('.test.ts') ? [join(dir, e.name)] : []
  );

describe('no page points at a redirected URL', () => {
  it('the sitemap and llms.txt list none', () => {
    expect(SITE_PATHS.filter((p) => redirect(p))).toEqual([]);
    expect(llmsFullTxt()).not.toMatch(/feega\.app\/blog\b/);
  });

  it('no source links to /blog', () => {
    const root = join(__dirname, '../..');
    const linking = sourceFiles(root).filter((f) => /href=["'`]\/blog\b/.test(readFileSync(f, 'utf8')));
    expect(linking).toEqual([]);
  });
});
