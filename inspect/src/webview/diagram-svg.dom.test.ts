import { describe, expect, it } from 'vitest';
import { cleanSvg, nodesOf } from './diagram-svg';

const wrap = (inner: string) => `<svg viewBox="0 0 10 10">${inner}</svg>`;

describe('a diagram never runs code or leaves the app', () => {
  it('drops a script, a handler and a javascript link', () => {
    const out = cleanSvg(wrap('<script>alert(1)</script><g onclick="alert(1)"><a href="javascript:alert(1)"><text>x</text></a></g>'))!;

    expect(out).not.toMatch(/script|onclick|javascript|<a/i);
    expect(out).toContain('<text>x</text>');
  });

  it('drops a remote image and a foreign object', () => {
    const out = cleanSvg(wrap('<image href="https://evil.test/a.png"/><foreignObject><img src="https://evil.test/b.png"></foreignObject><use href="https://evil.test/s.svg#a"/>'))!;

    expect(out).not.toMatch(/evil\.test|<image|foreignobject/i);
  });

  it('drops remote urls in styles and imports', () => {
    const out = cleanSvg(wrap('<style>@import url(https://evil.test/a.css); .a{fill:url(https://evil.test/p.svg#x)} .b{fill:url(#grad)}</style><rect style="background:url(https://evil.test/i.png)"/>'))!;

    expect(out).not.toMatch(/evil\.test|@import/i);
    expect(out).toContain('url(#grad)');
  });

  it('keeps links inside the drawing', () => {
    expect(cleanSvg(wrap('<use href="#a"/>'))).toContain('href="#a"');
  });

  it('refuses text that is no drawing', () => {
    expect(cleanSvg('<p>hi</p>')).toBeNull();
  });
});

describe('the size of a drawing', () => {
  it('is its own size, so text stays readable', () => {
    const out = cleanSvg('<svg viewBox="0 0 640 200" style="--_ff:BDO;max-width: 300px;" width="100%"><g/></svg>')!;

    expect(out).toContain('width="640"');
    expect(out).toContain('max-width:none');
    expect(out).toContain('--_ff:BDO');
    expect(out).not.toContain('300px');
  });
});

describe('the nodes of a drawing', () => {
  it('keep the words of a broken line apart', () => {
    const holder = document.createElement('div');
    holder.innerHTML = wrap('<g class="node" data-id="A"><text><tspan>Start trial</tspan><tspan>src/trial.ts</tspan></text></g>');

    expect(nodesOf(holder)).toEqual([{ id: 'A', label: 'Start trial src/trial.ts' }]);
  });

  it('list the id and the label of each node', () => {
    const holder = document.createElement('div');
    holder.innerHTML = wrap('<g class="node" data-id="A"><text>Pay  now</text></g><g class="node"><text>no id</text></g>');

    expect(nodesOf(holder)).toEqual([{ id: 'A', label: 'Pay now' }]);
  });
});
