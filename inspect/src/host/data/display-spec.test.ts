import { describe, expect, it } from 'vitest';
import { parseDashboard } from './dashboard-spec';
import { Color, DisplayKind, parseDisplays } from './display-spec';

const parse = (display: unknown) => parseDisplays(display, 'blocks[0].display');

describe('column display in the spec', () => {
  it('reads an enum with labelled, palette-coloured values', () => {
    const out = parse({ status: { kind: 'enum', values: { open: { label: 'Open', color: 'green' }, closed: { color: 'gray' } } } });

    expect(out).toEqual({ ok: true, value: { status: { kind: DisplayKind.Enum, values: { open: { label: 'Open', color: Color.Green }, closed: { color: Color.Gray } } } } });
  });

  it.each(['#ff0000', 'rgb(1,2,3)', 'red; background:url(x)', 'purple', 5])('refuses a colour outside the palette: %s', (color) => {
    const out = parse({ status: { kind: 'enum', values: { open: { color } } } });

    expect(out.ok).toBe(false);
    expect(JSON.stringify(out)).toMatch(/gray, orange, blue, green, red, yellow/);
  });

  it('reads every display kind with its options', () => {
    const out = parse({
      a: { kind: 'badge' },
      b: { kind: 'boolean' },
      c: { kind: 'number', decimals: 2, unit: 'kg' },
      d: { kind: 'currency', code: 'EUR' },
      e: { kind: 'percent', decimals: 1 },
      f: { kind: 'date' },
      g: { kind: 'relative' },
      h: { kind: 'link', label: 'Open' },
      i: { kind: 'avatar' },
      j: { kind: 'progress' },
      k: { kind: 'code' },
      l: { kind: 'longtext' },
      m: { kind: 'number', align: 'right', width: 'narrow' }
    });

    expect(out.ok).toBe(true);
    expect(out.ok && Object.keys(out.value)).toHaveLength(13);
    expect(out.ok && out.value.m).toEqual({ kind: DisplayKind.Number, align: 'right', width: 'narrow' });
  });

  it('refuses what is not a plain choice: unknown kinds, bad currency codes, css, html, scripts', () => {
    expect(parse({ a: { kind: 'html' } }).ok).toBe(false);
    expect(parse({ a: { kind: 'currency', code: 'euro' } }).ok).toBe(false);
    expect(parse({ a: { kind: 'currency' } }).ok).toBe(false);
    expect(parse({ a: { kind: 'number', decimals: 50 } }).ok).toBe(false);
    expect(parse({ a: { kind: 'badge', style: 'color:red' } }).ok).toBe(false);
    expect(parse({ a: { kind: 'badge', html: '<b>x</b>' } }).ok).toBe(false);
    expect(parse({ a: { kind: 'badge', align: 'justify' } }).ok).toBe(false);
    expect(parse({ a: { kind: 'enum' } }).ok).toBe(false);
    expect(parse([]).ok).toBe(false);
  });

  it('names the block and the column in the message', () => {
    expect(JSON.stringify(parse({ status: { kind: 'sparkle' } }))).toContain('blocks[0].display.status.kind');
  });
});

describe('display in a table block', () => {
  const spec = (display: unknown) => JSON.stringify({ title: 'T', blocks: [{ kind: 'table', source: { kind: 'file', path: 'd.json', format: 'json' }, display }] });

  it('is accepted on a table and kept in the dashboard', () => {
    const out = parseDashboard(spec({ done: { kind: 'boolean' } }));

    expect(out.ok && 'display' in out.dashboard.blocks[0] && out.dashboard.blocks[0].display).toEqual({ done: { kind: DisplayKind.Boolean } });
  });

  it('is refused with the reason when a colour is not in the palette', () => {
    const out = parseDashboard(spec({ s: { kind: 'enum', values: { a: { color: '#f00' } } } }));

    expect(out.ok).toBe(false);
    expect(!out.ok && out.problem).toContain('blocks[0].display.s.values.a.color');
  });
});
