import { describe, expect, it } from 'vitest';
import { analyze } from './check';
import { buildPage } from './page';

const TELLS = '<p>Unlock seamless, robust workflows — today — now. Elevate everything.</p><div class="card"><div class="card">x</div></div><div style="background:linear-gradient(#6366f1,#8b5cf6)">x</div>';

describe('markup flagged as an example of a tell', () => {
  it('is ignored by the checker, so a page can show what it looks for', () => {
    expect(analyze(`<div data-slop-example>${TELLS}</div>`, []).map((h) => h.id)).toEqual([]);
  });

  it('still flags the same markup when it is not flagged', () => {
    expect(analyze(TELLS, []).map((h) => h.id)).toEqual(expect.arrayContaining(['em-dash', 'stock-words', 'nested-cards', 'purple-gradient']));
  });

  it('leaves the text around it in place', () => {
    const page = buildPage('<h1>Plain heading</h1><div data-slop-example><p>hidden example text</p></div><p>Plain body text</p>');

    expect(page.text).toContain('Plain body text');
    expect(page.text).not.toContain('hidden example text');
  });
});
