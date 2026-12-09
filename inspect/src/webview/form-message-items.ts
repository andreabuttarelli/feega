import type { Edit } from '@feega/site-text/apply';
import { FORM_MESSAGE_SECTION, type FormMessage } from '@feega/site-text/form-messages';
import { FormKind, Patch, type FormItem } from './page-form';

const KEY_PREFIX = 'form:';
const LONG_MESSAGE = 60;

export function formMessageItems(messages: FormMessage[]): FormItem[] {
  const first = new Map<string, FormMessage>();
  messages.forEach((message) => first.has(message.text) || first.set(message.text, message));

  return [...first.values()].map((message) => ({ key: `${KEY_PREFIX}${message.id}`, at: `${message.file}:${message.line}:1`, tag: '', section: FORM_MESSAGE_SECTION, label: message.label, kind: message.text.length > LONG_MESSAGE ? FormKind.Long : FormKind.Short, value: message.text, locked: false, patch: Patch.Text }));
}

export function formMessageEdits(messages: FormMessage[], item: FormItem, value: string): Edit[] {
  const own = item.key.startsWith(KEY_PREFIX) ? messages.find((message) => `${KEY_PREFIX}${message.id}` === item.key) : undefined;

  return own ? messages.filter((message) => message.text === own.text).map(({ file, text, occurrence }) => ({ file, before: text, after: value, occurrence })) : [];
}
