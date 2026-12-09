import { describe, expect, it } from 'vitest';
import { readVariants } from './read-variants';

const BUTTON = `const buttonVariants = cva('a', { variants: { variant: { default: 'x', outline: 'y' }, size: { default: 'h', sm: 's' } }, defaultVariants: { variant: 'default', size: 'default' } });
export function Button(props) { return <button {...props} />; }
`;

const PAGE = `import { Button } from './ui/button';

export function Page() {
  return (
    <main>
      <Button variant="outline" size={mode}>Go</Button>
    </main>
  );
}
`;

const files: Record<string, string> = { 'src/ui/button.tsx': BUTTON, 'src/page.tsx': PAGE };
const read = async (path: string) => files[path] ?? null;

describe('variants of an instance', () => {
  it('pairs the axes of the component with the literals on the usage', async () => {
    const out = await readVariants(read, { component: 'src/ui/button.tsx', usage: { file: 'src/page.tsx', line: 5, col: 5 } });

    expect(out).toMatchObject({ ok: true, values: { variant: 'outline' }, dynamic: ['size'] });
    expect(out.ok && out.axes.map((a) => a.prop)).toEqual(['variant', 'size']);
  });

  it('reports a component without variants as none', async () => {
    const out = await readVariants(async () => 'export const B = () => <b />;', { component: 'src/ui/button.tsx', usage: { file: 'src/page.tsx', line: 5, col: 5 } });

    expect(out.ok && out.axes).toEqual([]);
  });
});
