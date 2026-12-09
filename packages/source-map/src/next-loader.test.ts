import { describe, expect, it } from 'vitest';
import feegaSourceLoader from './next-loader.ts';

const loaderOf = (resourcePath: string) => ({ resourcePath, getOptions: () => ({ root: '/app' }) });
const CARD = "export function Card({ size }: { size: 'sm' | 'lg' }) { return <p>{size}</p>; }\n";

describe('next loader', () => {
  it('registers the controls parsed from the source under the file id', () => {
    const out = feegaSourceLoader.call(loaderOf('/app/components/Card.tsx'), CARD);
    const registry: Record<string, unknown> = {};
    new Function('globalThis', out.slice(out.lastIndexOf(';globalThis')))(registry);

    const controls = [{ name: 'size', kind: 'select', required: true, options: ['sm', 'lg'] }];

    expect(registry.__feegaControls).toEqual({ 'components/Card.tsx': { Card: controls, default: controls } });
  });

  it('tags JSX in a .js page with its own line', () => {
    const page = 'export default function Home() {\n  return (\n    <main>\n      <h1>Hi</h1>\n    </main>\n  );\n}\n';

    const out = feegaSourceLoader.call(loaderOf('/app/src/pages/index.js'), page);

    expect(out).toContain('<h1 data-feega-src="src/pages/index.js:4:7">');
  });

  it('leaves a dependency untouched', () => {
    const dependency = 'export const a = () => <div>x</div>;\n';

    expect(feegaSourceLoader.call(loaderOf('/app/node_modules/ui/index.js'), dependency)).toBe(dependency);
  });

  it('adds nothing to a file with no component', () => {
    expect(feegaSourceLoader.call(loaderOf('/app/lib/math.ts'), 'export const a = 1;')).not.toContain('__feegaControls');
  });

  describe('page states', () => {
    const CLERK = `import { SignedIn } from '@clerk/nextjs';\nexport const A = () => <SignedIn><p>Hi</p></SignedIn>;\n`;

    it('gates a client component of the app router', () => {
      expect(feegaSourceLoader.call(loaderOf('/app/app/page.tsx'), `'use client';\n${CLERK}`)).toContain('__fgGate(__fgO_SignedIn');
    });

    it('leaves a server component of the app router alone', () => {
      expect(feegaSourceLoader.call(loaderOf('/app/src/app/page.tsx'), CLERK)).not.toContain('__fgGate');
    });

    it('gates a page of the pages router, which always runs in the browser too', () => {
      expect(feegaSourceLoader.call(loaderOf('/app/pages/index.tsx'), CLERK)).toContain('__fgGate(__fgO_SignedIn');
    });
  });
});
