import { describe, expect, it } from 'vitest';
import { FormatKind } from '@feega/site-text/i18n-format';
import type { FormatInfo } from '../host/content/formats';
import { FieldKind, fieldsOf, editOf } from './format-fields';

const price: FormatInfo = { description: 'price · EUR · it', kind: FormatKind.Currency, locale: null, currency: 'EUR', value: '1299', options: { style: 'currency', currency: 'EUR' } };
const date: FormatInfo = { description: 'date · it', kind: FormatKind.Date, locale: 'it', currency: null, value: '2026-12-09', options: { dateStyle: 'long' } };
const fns: FormatInfo = { description: 'date · it', kind: FormatKind.Date, locale: 'it', currency: null, value: '2026-12-09', options: { pattern: 'PPP' } };

describe('the fields a format offers in the right bar', () => {
  it('offers the value and the currency of a price', () => {
    expect(fieldsOf(price).map((f) => [f.name, f.kind, f.value])).toEqual([['value', FieldKind.Text, '1299'], ['currency', FieldKind.Text, 'EUR']]);
  });

  it('offers a date style as a choice among the known ones', () => {
    const style = fieldsOf(date).find((f) => f.name === 'dateStyle');

    expect(style).toMatchObject({ kind: FieldKind.Choice, value: 'long', choices: ['full', 'long', 'medium', 'short'] });
  });

  it('offers the date-fns pattern as text', () => {
    expect(fieldsOf(fns).find((f) => f.name === 'pattern')).toMatchObject({ kind: FieldKind.Text, value: 'PPP' });
  });

  it('turns a field change into the edit the host writes', () => {
    expect(editOf('value', '49.9')).toEqual({ value: '49.9' });
    expect(editOf('currency', 'USD')).toEqual({ currency: 'USD' });
    expect(editOf('dateStyle', 'short')).toEqual({ options: { dateStyle: 'short' } });
    expect(editOf('pattern', 'dd/MM')).toEqual({ options: { pattern: 'dd/MM' } });
  });
});
