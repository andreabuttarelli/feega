import { describe, expect, it } from 'vitest';
import { scanButtons } from './detached-buttons';

const BUTTON = {
  path: 'src/lib/Button.svelte',
  text: '<script>let { variant = "primary" } = $props();</script>\n<button class={variant}><slot /></button>\n<style>\n  button { padding: 8px 16px; border-radius: 6px; font-size: 14px; font-weight: 600; }\n  .primary { background: #0a84ff; color: #fff; }\n  .ghost { background: transparent; color: #111; }\n</style>\n'
};
const PAGE = (body: string) => ({ path: 'src/routes/+page.svelte', text: `<script>import Button from '../lib/Button.svelte';</script>\n${body}\n` });
const USED = '<Button variant="primary">A</Button>\n<Button variant="primary">B</Button>\n<Button variant="ghost">C</Button>\n';

describe('buttons that skip the shared Button', () => {
  it('finds the shared component by how often buttons use it', () => {
    const { reference } = scanButtons([BUTTON, PAGE(USED)], []);

    expect(reference).toMatchObject({ name: 'Button', kind: 'component', uses: 3, variants: ['primary', 'ghost'], importFrom: '../lib/Button.svelte' });
  });

  it('flags a raw button with file and line, and not the component itself', () => {
    const { detached } = scanButtons([BUTTON, PAGE(`${USED}<button class="cta">Buy</button>`)], []);

    expect(detached.map((d) => [d.file, d.line, d.tag, d.label])).toEqual([['src/routes/+page.svelte', 5, 'button', 'Buy']]);
  });

  it('flags an a styled as a button and a role=button', () => {
    const { detached } = scanButtons([BUTTON, PAGE(`${USED}<a class="btn-like" href="/x">Go</a>\n<div role="button">Hi</div>\n<a href="/plain">link</a>`)], []);

    expect(detached.map((d) => d.tag)).toEqual(['a', 'div']);
  });

  it('shows how the raw button differs from the nearest variant', () => {
    const page = { path: 'src/routes/+page.svelte', text: `<script>import Button from '../lib/Button.svelte';</script>\n${USED}<button class="cta">Buy</button>\n<style>\n  .cta { padding: 6px 10px; border-radius: 0; background: #0a84ff; color: #fff; font-size: 14px; font-weight: 600; }\n</style>\n` };

    const [found] = scanButtons([BUTTON, page], []).detached;

    expect(found.variant).toBe('primary');
    expect(found.differences).toEqual([{ prop: 'padding', found: '6px 10px', expected: '8px 16px' }, { prop: 'radius', found: '0', expected: '6px' }]);
  });

  it('flags nothing when the project has no shared button', () => {
    expect(scanButtons([PAGE('<button>a</button><button>b</button>')], []).detached).toEqual([]);
  });

  it('follows a button class when that is what the project uses', () => {
    const css = { path: 'src/app.css', text: '.btn { padding: 8px 16px; border-radius: 6px; }\n.btn-primary { background: #0a84ff; }\n' };
    const html = { path: 'src/A.svelte', text: '<button class="btn btn-primary">a</button>\n<button class="btn">b</button>\n<button class="mine">c</button>\n' };

    const { reference, detached } = scanButtons([css, html], []);

    expect(reference).toMatchObject({ name: 'btn', kind: 'class', uses: 2 });
    expect(detached.map((d) => d.line)).toEqual([3]);
  });

  it('skips an excepted button', () => {
    const files = [BUTTON, PAGE(`${USED}<button class="cta">Buy</button>`)];

    expect(scanButtons(files, [{ file: 'src/routes/+page.svelte', context: '<button class="cta">Buy</button>', literal: '<button' }]).detached).toEqual([]);
  });

  it('does not count a colour that is the same through a variable', () => {
    const page = { path: 'src/routes/+page.svelte', text: `<script>import Button from '../lib/Button.svelte';</script>\n${USED}<button class="cta">Buy</button>\n<style>\n  .cta { background: #0a84ff; padding: 8px 16px; }\n</style>\n` };
    const theme = { path: 'src/app.css', text: ':root { --brand: #0a84ff; }\n' };
    const button = { ...BUTTON, text: BUTTON.text.replace('#0a84ff', 'var(--brand)') };

    expect(scanButtons([button, page, theme], []).detached[0].differences).toEqual([]);
  });
});
