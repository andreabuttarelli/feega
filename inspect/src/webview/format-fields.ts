import { FormatKind, type FormatEdit } from '@feega/site-text/i18n-format';
import type { FormatInfo } from '../host/content/formats';

export enum FieldKind {
  Text = 'text',
  Choice = 'choice'
}

export type FormatField = { name: string; label: string; kind: FieldKind; value: string; choices?: string[] };

const STYLES = ['full', 'long', 'medium', 'short'];

const CHOICES: Record<string, string[]> = {
  dateStyle: STYLES,
  timeStyle: STYLES,
  currencyDisplay: ['symbol', 'narrowSymbol', 'code', 'name'],
  notation: ['standard', 'compact']
};

const OWN: Record<string, 'value' | 'currency'> = { value: 'value', currency: 'currency' };

const LABELS: Record<string, string> = { value: 'Value', currency: 'Currency', dateStyle: 'Date style', timeStyle: 'Time style', currencyDisplay: 'Currency shown as', notation: 'Notation', pattern: 'Pattern' };

const OPTION_ORDER = ['pattern', 'dateStyle', 'timeStyle', 'currencyDisplay', 'notation'];

export function fieldsOf(info: FormatInfo): FormatField[] {
  const own: FormatField[] = [{ name: 'value', label: LABELS.value, kind: FieldKind.Text, value: info.value }];
  if (info.kind === FormatKind.Currency && info.currency) {
    own.push({ name: 'currency', label: LABELS.currency, kind: FieldKind.Text, value: info.currency });
  }
  const options = OPTION_ORDER.filter((name) => info.options[name] !== undefined).map((name) => ({ name, label: LABELS[name], kind: CHOICES[name] ? FieldKind.Choice : FieldKind.Text, value: info.options[name], ...(CHOICES[name] && { choices: CHOICES[name] }) }));

  return [...own, ...options];
}

export function editOf(name: string, value: string): FormatEdit {
  const own = OWN[name];

  return own ? { [own]: value } : { options: { [name]: value } };
}
