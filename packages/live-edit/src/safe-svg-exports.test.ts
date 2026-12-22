import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { safeSvg } from './safe-svg';

const exported = (name: string) => readFileSync(join(__dirname, 'svg-exports', `${name}.svg`), 'utf8');

describe('an export from a design tool', () => {
  it('Illustrator: turns the style rules into attributes on the elements they match', () => {
    const out = safeSvg(exported('illustrator'));

    expect(out).not.toMatch(/<style|\.st0|\{/);
    expect(out).toContain('<circle class="st0" cx="30" cy="30" r="20" fill="#FF0000"/>');
    for (const attribute of ['fill="none"', 'stroke="#000000"', 'stroke-width="2"', 'stroke-miterlimit="10"', 'stroke-linejoin="round"']) {
      expect(out.match(/<rect[^>]*>/)![0]).toContain(attribute);
    }
    expect(out).toContain('<g class="st2" opacity="0.5">');
    expect(out).toContain('style="enable-background:new 0 0 100 100;"');
  });

  it('Illustrator: two pasted icons that both use .cls-1 keep their own colours', () => {
    const icon = (fill: string) => `<svg><style>.cls-1{fill:${fill}}</style><rect class="cls-1" width="1" height="1"/></svg>`;
    const page = safeSvg(icon('#ff0000')) + safeSvg(icon('#0000ff'));

    expect(page).toContain('fill="#ff0000"');
    expect(page).toContain('fill="#0000ff"');
    expect(page).not.toContain('<style');
  });

  it('Figma: comes back as it was, gradient, clip path and all', () => {
    const source = exported('figma');
    const out = safeSvg(source);

    expect(out.replace(/\s+/g, '')).toBe(source.replace(/\s+/g, ''));
  });

  it('Inkscape: keeps the drawing and its inline styles, drops the editor metadata', () => {
    const out = safeSvg(exported('inkscape'));

    expect(out).toContain('style="fill:#ff0000;fill-opacity:1;stroke:#000000;stroke-width:0.5"');
    expect(out).toContain('d="M 10,60 H 90"');
    expect(out).not.toMatch(/<sodipodi|<metadata|<rdf|<script/);
  });

  it('Sketch: keeps the masks, the fragment links and a raster picture', () => {
    const out = safeSvg(exported('sketch')).replace(/>\s+</g, '><');

    expect(out).toContain('<mask id="mask-2" fill="white"><use xlink:href="#path-1"></use></mask>');
    expect(out).toContain('<use id="Rectangle" fill="#D8D8D8" xlink:href="#path-1"></use>');
    expect(out).toContain('<image x="0" y="14" width="8" height="8" xlink:href="data:image/png;base64,iVBOR');
  });

  it('keeps no rule that reaches outside the page or hides code', () => {
    const out = safeSvg('<svg><style>.a{fill:url(https://x.test/a)} .b{fill:red;background:url(x)} @import url(x); .c{fill:blue} g .d{fill:green} .e{font-family:"x\\"}</style><rect class="a b c d e"/></svg>');

    expect(out).toBe('<svg><rect class="a b c d e" fill="blue"/></svg>');
  });

  it('refuses a vector picture inside an image and any outside picture', () => {
    expect(safeSvg('<svg><image xlink:href="data:image/svg+xml;base64,AAAA"/><image href="https://x.test/a.png"/></svg>')).toBe('<svg><image/><image/></svg>');
  });
});
