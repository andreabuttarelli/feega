import { describe, expect, it } from 'vitest';
import { turnFindings } from './turn-findings';

const css = { path: 'src/app.css', text: ':root { --spacing-4: 16px; }' };
const button = { path: 'src/Button.svelte', text: "<script lang=\"ts\">let { variant }: { variant?: 'primary' | 'ghost' } = $props();</script>\n<button></button>\n<style>button { padding: 16px; }</style>\n" };

const before = "<div></div>\n<style>\n.old { padding: 17px; }\n</style>\n";
const project = (page: string) => [css, button, { path: 'src/Page.svelte', text: page }];
const run = (after: string, start: string | null = before) => turnFindings(project(after), [{ path: 'src/Page.svelte', before: start, after }], []);

describe('turnFindings', () => {
  it('reports only what the turn added', () => {
    const after = before.replace('</style>', '.new { margin: 18px; }\n</style>');
    expect(run(after).map((f) => `${f.kind} ${f.literal} ${f.replacement}`)).toEqual(['scale 18px var(--spacing-4)']);
  });

  it('counts a second copy of an old value as new', () => {
    const after = before.replace('</style>', '.old { padding: 17px; }\n</style>');
    expect(run(after)).toHaveLength(1);
  });

  it('reports a variant the component does not have', () => {
    const after = '<Button variant="solid">Go</Button>\n<Button variant="ghost">No</Button>\n';
    expect(run(after).map((f) => f.message)).toEqual(['<Button variant="solid"> does not exist: primary or ghost']);
  });

  it('reports a detached button', () => {
    const uses = '<Button variant="ghost">A</Button>\n<Button variant="ghost">B</Button>\n';
    const after = `${uses}<button style="padding: var(--spacing-4)">C</button>\n`;
    expect(run(after, uses).map((f) => f.kind)).toEqual(['button']);
  });

  it('honours exceptions', () => {
    const after = '<div></div>\n<style>\n.a { padding: 17px; }\n</style>\n';
    const [found] = run(after, null);
    expect(turnFindings(project(after), [{ path: 'src/Page.svelte', before: null, after }], [{ file: found.file, context: found.context, literal: found.literal }])).toEqual([]);
  });
});
