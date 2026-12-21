import { describe, expect, it } from 'vitest';
import { Color, DisplayKind, type Display } from '../host/data/display-spec';
import { CellView, EditorKind, cellView, editorOf } from './display-cell';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const view = (display: Display | undefined, value: unknown) => cellView(display, value, NOW);

describe('how a cell is drawn', () => {
  it('draws plain text when nothing is declared, and the empty value as a dash', () => {
    expect(view(undefined, 'hi')).toEqual({ kind: CellView.Text, text: 'hi' });
    expect(view({ kind: DisplayKind.Badge }, null)).toEqual({ kind: CellView.Text, text: '–' });
  });

  it('draws an enum value as a chip with its label and colour, and an unknown value as a neutral chip', () => {
    const display: Display = { kind: DisplayKind.Enum, values: { open: { label: 'Open', color: Color.Green } } };

    expect(view(display, 'open')).toEqual({ kind: CellView.Chip, text: 'Open', color: Color.Green });
    expect(view(display, 'weird')).toEqual({ kind: CellView.Chip, text: 'weird', color: Color.Gray });
  });

  it('draws a boolean with no declared display as a check or a dash, never the word', () => {
    expect(view(undefined, true)).toEqual({ kind: CellView.Check, on: true, text: 'Yes' });
    expect(view(undefined, false)).toEqual({ kind: CellView.Check, on: false, text: 'No' });
  });

  it('draws a boolean as a check or a dot', () => {
    expect(view({ kind: DisplayKind.Boolean }, true)).toEqual({ kind: CellView.Check, on: true, text: 'Yes' });
    expect(view({ kind: DisplayKind.Boolean }, false)).toEqual({ kind: CellView.Check, on: false, text: 'No' });
  });

  it('formats numbers, currency and percent in a fixed locale', () => {
    expect(view({ kind: DisplayKind.Number, decimals: 1, unit: 'kg' }, 1234.56)).toEqual({ kind: CellView.Text, text: '1,234.6 kg', align: 'right' });
    expect(view({ kind: DisplayKind.Currency, code: 'EUR' }, 1234.5)).toEqual({ kind: CellView.Text, text: '€1,234.50', align: 'right' });
    expect(view({ kind: DisplayKind.Percent, decimals: 0 }, 0.256)).toEqual({ kind: CellView.Text, text: '26%', align: 'right' });
    expect(view({ kind: DisplayKind.Number }, 'abc')).toEqual({ kind: CellView.Text, text: 'abc' });
  });

  it('formats dates and relative time', () => {
    expect(view({ kind: DisplayKind.Date }, '2026-12-07')).toEqual({ kind: CellView.Text, text: 'Dec 7, 2026' });
    expect(view({ kind: DisplayKind.Relative }, '2026-12-19T12:00:00Z')).toEqual({ kind: CellView.Text, text: '1 day ago' });
    expect(view({ kind: DisplayKind.Relative }, '2026-12-20T14:00:00Z')).toEqual({ kind: CellView.Text, text: 'in 2 hours' });
    expect(view({ kind: DisplayKind.Date }, 'not a date')).toEqual({ kind: CellView.Text, text: 'not a date' });
  });

  it('links only http and https, and draws anything else as text', () => {
    expect(view({ kind: DisplayKind.Link }, 'https://feega.app/x')).toEqual({ kind: CellView.Link, href: 'https://feega.app/x', text: 'https://feega.app/x' });
    expect(view({ kind: DisplayKind.Link, label: 'Open' }, 'http://a.b')).toEqual({ kind: CellView.Link, href: 'http://a.b/', text: 'Open' });
    for (const value of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', '//evil.com', 'ftp://x']) {
      expect(view({ kind: DisplayKind.Link }, value)).toEqual({ kind: CellView.Text, text: value });
    }
  });

  it('draws avatars as initials only, never an image', () => {
    expect(view({ kind: DisplayKind.Avatar }, 'Ada Lovelace')).toEqual({ kind: CellView.Initials, text: 'AL', name: 'Ada Lovelace' });
    expect(view({ kind: DisplayKind.Avatar }, 'https://evil.com/a.png')).toMatchObject({ kind: CellView.Initials });
    expect(JSON.stringify(view({ kind: DisplayKind.Avatar }, 'https://evil.com/a.png'))).not.toContain('src');
  });

  it('draws progress as a share between 0 and 1', () => {
    expect(view({ kind: DisplayKind.Progress }, 0.4)).toEqual({ kind: CellView.Bar, share: 0.4, text: '40%' });
    expect(view({ kind: DisplayKind.Progress }, 7)).toEqual({ kind: CellView.Bar, share: 1, text: '100%' });
    expect(view({ kind: DisplayKind.Progress }, -2)).toEqual({ kind: CellView.Bar, share: 0, text: '0%' });
  });

  it('draws code as mono and long text truncated with the full text as tooltip', () => {
    expect(view({ kind: DisplayKind.Code }, 'a=1')).toEqual({ kind: CellView.Text, text: 'a=1', mono: true });
    const long = 'x'.repeat(500);
    const out = view({ kind: DisplayKind.LongText }, long);

    expect(out).toMatchObject({ kind: CellView.Text, tooltip: long });
    expect(out.kind === CellView.Text && out.text.length).toBeLessThan(long.length);
  });

  it('keeps markup as text, never as html', () => {
    expect(view({ kind: DisplayKind.Badge }, '<img src=x onerror=alert(1)>')).toEqual({ kind: CellView.Chip, text: '<img src=x onerror=alert(1)>', color: Color.Gray });
  });
});

describe('how a cell is edited', () => {
  it('uses a select with only the declared values for an enum', () => {
    expect(editorOf({ kind: DisplayKind.Enum, values: { open: { color: Color.Green }, closed: { color: Color.Gray } } }, 'text')).toEqual({ kind: EditorKind.Select, options: ['open', 'closed'] });
  });

  it('uses a toggle, a number input or a date input by display, else by column type', () => {
    expect(editorOf({ kind: DisplayKind.Boolean }, 'text')).toEqual({ kind: EditorKind.Toggle });
    expect(editorOf({ kind: DisplayKind.Currency, code: 'EUR' }, 'text')).toEqual({ kind: EditorKind.Number });
    expect(editorOf({ kind: DisplayKind.Date }, 'text')).toEqual({ kind: EditorKind.Date });
    expect(editorOf(undefined, 'number')).toEqual({ kind: EditorKind.Number });
    expect(editorOf(undefined, 'text')).toEqual({ kind: EditorKind.Text });
  });
});
