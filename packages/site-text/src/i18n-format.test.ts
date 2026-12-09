import { describe, expect, it } from 'vitest';
import { FormatKind, FormatLibrary, Outcome, describeFormat, formatOf, rewriteFormat } from './i18n-format';

const found = (inner: string) => {
  const out = formatOf(inner);
  if (out.outcome !== Outcome.Literal) {
    throw new Error(`not literal: ${out.outcome}`);
  }

  return out.format;
};

describe('formatted values in code', () => {
  it('reads a currency from Intl.NumberFormat', () => {
    const format = found("{new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(1299)}");

    expect(format).toMatchObject({ library: FormatLibrary.IntlNumber, kind: FormatKind.Currency, locale: 'it-IT', currency: 'EUR', value: '1299' });
  });

  it('reads a date from Intl.DateTimeFormat', () => {
    const format = found("{new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date('2026-12-09'))}");

    expect(format).toMatchObject({ library: FormatLibrary.IntlDate, kind: FormatKind.Date, locale: 'en', value: '2026-12-09', options: { dateStyle: 'long' } });
  });

  it('reads toLocaleString on a number and on a date', () => {
    expect(found("{(1299.5).toLocaleString('de-DE', { style: 'currency', currency: 'USD' })}")).toMatchObject({ library: FormatLibrary.ToLocale, kind: FormatKind.Currency, currency: 'USD', value: '1299.5' });
    expect(found("{new Date('2026-12-09').toLocaleDateString('it')}")).toMatchObject({ library: FormatLibrary.ToLocale, kind: FormatKind.Date, locale: 'it' });
  });

  it('takes the page language when the locale is a variable or a call', () => {
    expect(found("{new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'EUR' }).format(1299)}").locale).toBeNull();
    expect(found("{new Intl.NumberFormat(locale).format(3)}").locale).toBeNull();
  });

  it('reads a percentage', () => {
    expect(found("{new Intl.NumberFormat('en', { style: 'percent' }).format(0.25)}").kind).toBe(FormatKind.Percent);
  });

  it('reads date-fns format with its locale', () => {
    expect(found("{format(new Date('2026-12-09'), 'PPP', { locale: it })}")).toMatchObject({ library: FormatLibrary.DateFns, kind: FormatKind.Date, locale: 'it', value: '2026-12-09', options: { pattern: 'PPP' } });
  });

  it('reads next-intl format.number and format.dateTime, on the page locale', () => {
    expect(found("{format.number(1299, { style: 'currency', currency: 'EUR' })}")).toMatchObject({ library: FormatLibrary.NextIntl, kind: FormatKind.Currency, locale: null, currency: 'EUR' });
    expect(found("{format.dateTime(new Date('2026-12-09'), { dateStyle: 'medium' })}")).toMatchObject({ library: FormatLibrary.NextIntl, kind: FormatKind.Date, value: '2026-12-09' });
  });

  it('locks a format whose value is not a literal and says where it comes from', () => {
    const out = formatOf("{new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' }).format(product.price)}");

    expect(out).toMatchObject({ outcome: Outcome.Locked });
    expect(out.outcome === Outcome.Locked && out.hint).toContain('product.price');
  });

  it('locks a currency that is not a literal', () => {
    expect(formatOf("{new Intl.NumberFormat('en', { style: 'currency', currency: code }).format(10)}").outcome).toBe(Outcome.Locked);
  });

  it('ignores plain text and translation calls', () => {
    expect(formatOf('Hello').outcome).toBe(Outcome.NotFormat);
    expect(formatOf("{t('title')}").outcome).toBe(Outcome.NotFormat);
  });
});

describe('describing a format', () => {
  it('says what it is, the currency and the language', () => {
    expect(describeFormat(found("{format.number(1299, { style: 'currency', currency: 'EUR' })}"), 'it')).toBe('price · EUR · it');
    expect(describeFormat(found("{new Intl.DateTimeFormat('en-GB').format(new Date('2026-12-09'))}"), 'it')).toBe('date · en-GB');
    expect(describeFormat(found("{format.number(3)}"), 'it')).toBe('number · it');
  });
});

describe('rewriting the literal parts', () => {
  const INNER = "\n  {new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(1299)}\n";

  it('changes the value and keeps the rest', () => {
    expect(rewriteFormat(INNER, { value: '49.9' })).toEqual({ ok: true, inner: INNER.replace('1299', '49.9') });
  });

  it('changes the currency', () => {
    expect(rewriteFormat(INNER, { currency: 'USD' })).toEqual({ ok: true, inner: INNER.replace("'EUR'", "'USD'") });
  });

  it('changes an option that is there and adds one that is not', () => {
    const date = "{new Intl.DateTimeFormat('en', { dateStyle: 'long' }).format(new Date('2026-12-09'))}";

    expect(rewriteFormat(date, { options: { dateStyle: 'short' } })).toEqual({ ok: true, inner: date.replace("'long'", "'short'") });
    expect(rewriteFormat(date, { options: { timeStyle: 'short' } })).toEqual({ ok: true, inner: date.replace("dateStyle: 'long' }", "dateStyle: 'long', timeStyle: 'short' }") });
  });

  it('adds an options object where there is none', () => {
    expect(rewriteFormat("{format.number(3)}", { options: { style: 'percent' } })).toEqual({ ok: true, inner: "{format.number(3, { style: 'percent' })}" });
  });

  it('changes a date value and the date-fns pattern', () => {
    const inner = "{format(new Date('2026-12-09'), 'PPP', { locale: it })}";

    expect(rewriteFormat(inner, { value: '2027-01-02' })).toEqual({ ok: true, inner: inner.replace('2026-12-09', '2027-01-02') });
    expect(rewriteFormat(inner, { options: { pattern: 'dd/MM/yyyy' } })).toEqual({ ok: true, inner: inner.replace("'PPP'", "'dd/MM/yyyy'") });
  });

  it('refuses a number that is not a number, a date that is not a date, a currency that is not a code', () => {
    expect(rewriteFormat(INNER, { value: 'abc' })).toMatchObject({ ok: false });
    expect(rewriteFormat("{format.dateTime(new Date('2026-12-09'))}", { value: 'tomorrow' })).toMatchObject({ ok: false });
    expect(rewriteFormat(INNER, { currency: 'euro' })).toMatchObject({ ok: false });
  });

  it('refuses to rewrite a locked format', () => {
    expect(rewriteFormat('{format.number(price)}', { value: '3' })).toMatchObject({ ok: false });
  });
});
