import { describe, expect, it, vi } from 'vitest';
import { docRequestOf, tellApp } from './diagram-page';
import { TargetKind } from './diagram-targets';

describe('the page that shows a Markdown file', () => {
  it('takes a file and an optional block', () => {
    expect(docRequestOf('?doc=docs/plan.md&block=2')).toEqual({ path: 'docs/plan.md', block: 2 });
    expect(docRequestOf('?doc=docs/plan.md')).toEqual({ path: 'docs/plan.md', block: null });
    expect(docRequestOf('?doc=docs/plan.md&block=-1')).toEqual({ path: 'docs/plan.md', block: null });
    expect(docRequestOf('?doc=docs/plan.md&block=x')).toEqual({ path: 'docs/plan.md', block: null });
  });

  it('is not a page without a file', () => {
    expect(docRequestOf('')).toBeNull();
    expect(docRequestOf('?content=1')).toBeNull();
    expect(docRequestOf(`?doc=${'a'.repeat(501)}`)).toBeNull();
  });

  it('never asks for a path outside the project', () => {
    for (const path of ['/etc/notes.md', '../notes.md', 'docs/../../notes.md', 'C:\\notes.md', '\\\\share\\notes.md']) {
      expect(docRequestOf(`?doc=${encodeURIComponent(path)}`)).toBeNull();
    }
  });

  it('tells the app which node was clicked', () => {
    const post = vi.fn();
    const from = { ReactNativeWebView: { postMessage: post } } as { parent?: unknown };
    from.parent = from;

    tellApp({ kind: TargetKind.File, path: '/p/a.ts', line: 3 }, from as never);

    expect(JSON.parse(post.mock.calls[0][0])).toEqual({ kind: 'feega-diagram-node', target: { kind: 'file', path: '/p/a.ts', line: 3 } });
  });
});
