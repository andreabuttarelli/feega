import { describe, expect, it } from 'vitest';
import { staticallyInlined } from './variant-dynamic';

const slug = { slug: 'primo-post' };

describe('inlining route params into a static page', () => {
  it.each([
    ['SvelteKit page store', `<h1>{$page.params.slug}</h1>`, `<h1>{'primo-post'}</h1>`],
    ['SvelteKit load', `export const load = ({ params }) => fetch(\`/api/\${params.slug}\`);`, `export const load = ({ params }) => fetch(\`/api/\${'primo-post'}\`);`],
    ['Next props', `export default async function Page({ params }: { params: Promise<{ slug: string }> }) {\n  const { slug } = await params;\n  return <h1>{slug}</h1>;\n}`, `export default async function Page({ params }: { params: Promise<{ slug: string }> }) {\n  const slug = 'primo-post';\n  return <h1>{slug}</h1>;\n}`],
    ['Next awaited member', `const title = (await params).slug;`, `const title = 'primo-post';`],
    ['Nuxt route', `const route = useRoute();\nconst id = route.params.slug;`, `const route = useRoute();\nconst id = 'primo-post';`],
    ['Astro', `const { slug } = Astro.params;`, `const slug = 'primo-post';`],
    ['Remix hook', `const { slug: id } = useParams();`, `const id = 'primo-post';`],
    ['indexed access', `const v = params['slug'];`, `const v = 'primo-post';`]
  ])('%s', (_name, text, expected) => {
    expect(staticallyInlined(text, slug)).toBe(expected);
  });

  it('refuses when params are used in a way it cannot rewrite', () => {
    expect(staticallyInlined(`export const load = ({ params }) => lookup(params);`, slug)).toBeNull();
    expect(staticallyInlined(`const { other } = params;`, slug)).toBeNull();
    expect(staticallyInlined(`const { slug = 'x' } = params;`, slug)).toBeNull();
  });

  it('refuses when the page declares the paths it is built for', () => {
    expect(staticallyInlined(`export function generateStaticParams() { return []; }\nconst s = params.slug;`, slug)).toBeNull();
    expect(staticallyInlined(`export const entries = () => [{ slug: 'a' }];\n{$page.params.slug}`, slug)).toBeNull();
  });

  it('refuses values that are not plain path text', () => {
    expect(staticallyInlined(`const s = params.slug;`, { slug: `it's` })).toBeNull();
  });

  it('leaves a page with no params alone', () => {
    expect(staticallyInlined(`<h1>Hello</h1>`, slug)).toBe(`<h1>Hello</h1>`);
  });
});
