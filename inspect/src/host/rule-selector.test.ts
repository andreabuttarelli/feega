import { describe, expect, it } from 'vitest';
import { selectorAt } from './rule-selector';

const SOURCE = ['<h1 style="color: #fff">Hi</h1>', '<style>', '  .lead {', '    color: white;', '  }', '  .cta:hover, .btn {', '    background: #ff6a1a;', '  }', '</style>'].join('\n');

describe('selectorAt', () => {
  it('finds the rule that holds the position', () => {
    expect(selectorAt(SOURCE, 4, 12)).toBe('.lead');
  });

  it('drops pseudo classes and keeps the first selector', () => {
    expect(selectorAt(SOURCE, 7, 17)).toBe('.cta');
  });

  it('reads the rule on a line that holds many', () => {
    const line = '<style>a{color:red}.cta { color: #fff; }</style>';
    expect(selectorAt(line, 1, line.indexOf('#fff') + 1)).toBe('.cta');
  });

  it('is null on an element with an inline style', () => {
    expect(selectorAt(SOURCE, 1, 19)).toBeNull();
  });
  it('finds the rule deep in a large file without crashing the host', () => {
    const big = `${'.pad { color: red; }\n'.repeat(20000)}.hero {\n  color: blue;\n}`;

    expect(selectorAt(big, 20002, 3)).toBe('.hero');
  });
});
