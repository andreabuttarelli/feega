import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listRoutes } from './project-routes';
import { listingPaths, parentOf } from './route-listing';

function project(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'feega-data-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }

  return root;
}

const sourcedOf = async (root: string, route: string) => (await listRoutes(root)).find((r) => r.route === route)?.sourced;

const TEMPLATES_ROUTE = 'src/routes/templates/[id=template]/+page.server.ts';
const ENTRIES = `import { TEMPLATES } from '$lib/site/templates/library';
export const entries = () => TEMPLATES.filter((t) => !folded(t)).map((t) => ({ id: t.id }));`;

describe('examples from data modules', () => {
  it('reads ids from the modules the entries generator imports', async () => {
    const root = project({
      [TEMPLATES_ROUTE]: ENTRIES,
      'src/routes/templates/[id=template]/+page.svelte': '',
      'src/lib/site/templates/library.ts': `import { ITEMS } from './items';\nexport const TEMPLATES = [...ITEMS].sort();`,
      'src/lib/site/templates/items.ts': `export const ITEMS = [{ id: 'hero-aurora', name: 'Aurora' }, { id: 'pricing-trio', name: 'Trio' }];`
    });

    expect(await sourcedOf(root, '/templates/[id=template]')).toEqual(['/templates/hero-aurora', '/templates/pricing-trio']);
  });

  it('reads slug fields from an array in the same file', async () => {
    const root = project({
      'src/routes/plugins/[id]/+page.ts': `import { PLUGINS } from '$lib/plugins';\nexport const entries = () => PLUGINS.filter((p) => p.ok).map(({ id }) => ({ id }));`,
      'src/routes/plugins/[id]/+page.svelte': '',
      'src/lib/plugins.ts': `export const PLUGINS = [{ id: 'mesh-gradient', ok: true }];`
    });

    expect(await sourcedOf(root, '/plugins/[id]')).toEqual(['/plugins/mesh-gradient']);
  });

  it('prefers modules named like the route over unrelated imports', async () => {
    const root = project({
      'src/routes/templates/[id]/+page.server.ts': `import { TEMPLATES } from '$lib/templates/library';\nexport const entries = () => TEMPLATES.map((t) => ({ id: t.id }));`,
      'src/routes/templates/[id]/+page.svelte': '',
      'src/lib/templates/library.ts': `import { ALTS } from '$lib/alternatives';\nexport const TEMPLATES = [{ id: 'hero-aurora' }];`,
      'src/lib/alternatives.ts': `export const ALTS = [{ id: 'figma-alternative' }];`
    });

    expect(await sourcedOf(root, '/templates/[id]')).toEqual(['/templates/hero-aurora']);
  });

  it('ignores ids that do not fit the route', async () => {
    const root = project({
      'src/routes/for/[slug]/+page.ts': `import { STACKS } from '$lib/stacks';\nexport const entries = () => STACKS.map((s) => ({ slug: s.slug }));`,
      'src/routes/for/[slug]/+page.svelte': '',
      'src/lib/stacks.ts': `export const STACKS = [{ slug: 'react', name: 'React' }];\nconst label = { id: 'x/y' };`
    });

    expect(await sourcedOf(root, '/for/[slug]')).toEqual(['/for/react']);
  });
});

describe('listing page fallback', () => {
  it('names the parent listing of a route', () => {
    expect(parentOf('/plugins/[id]')).toBe('/plugins');
    expect(parentOf('/[doc=legal]')).toBe('/');
  });

  it('takes links that match the route from the listing html', () => {
    const html = '<a href="/plugins/icons">Icons</a><a href="/plugins/mesh-gradient">Mesh</a><a href="/about">About</a><a href="https://x.dev/plugins/foreign">x</a>';

    expect(listingPaths('/plugins/[id]', html)).toEqual(['/plugins/icons', '/plugins/mesh-gradient']);
  });
});
