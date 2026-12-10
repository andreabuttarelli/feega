import { describe, expect, it } from 'vitest';
import type { FormMessage } from '@feega/site-text/form-messages';
import { FormKind, Patch } from './page-form';
import { formMessageEdits, formMessageItems } from './form-message-items';

const MESSAGE: FormMessage = { id: 'src/s.ts:40', kind: 'validation' as FormMessage['kind'], label: 'Validation message', text: 'Name is required', file: 'src/s.ts', occurrence: 1, line: 2, places: 1 };

describe('formMessageItems', () => {
  it('shows each message in the Form messages section, editable', () => {
    expect(formMessageItems([MESSAGE])).toEqual([{ key: 'form:src/s.ts:40', at: 'src/s.ts:2:1', tag: '', section: 'Form messages', label: 'Validation message', kind: FormKind.Short, value: 'Name is required', locked: false, patch: Patch.Text }]);
  });

  it('shows a message used in several places once', () => {
    expect(formMessageItems([MESSAGE, { ...MESSAGE, id: 'src/t.ts:9', file: 'src/t.ts', occurrence: 0 }])).toHaveLength(1);
  });
});

describe('formMessageEdits', () => {
  it('turns an edited item into a text edit at the message place', () => {
    const [item] = formMessageItems([MESSAGE]);

    expect(formMessageEdits([MESSAGE], item, 'Tell us your name')).toEqual([{ file: 'src/s.ts', before: 'Name is required', after: 'Tell us your name', occurrence: 1 }]);
  });

  it('writes every place a message is used in', () => {
    const twice = [MESSAGE, { ...MESSAGE, id: 'src/t.ts:9', file: 'src/t.ts', occurrence: 0 }];

    expect(formMessageEdits(twice, formMessageItems(twice)[0], 'x').map((edit) => edit.file)).toEqual(['src/s.ts', 'src/t.ts']);
  });

  it('knows an item that is not a form message', () => {
    expect(formMessageEdits([MESSAGE], { ...formMessageItems([MESSAGE])[0], key: 'o1' }, 'x')).toEqual([]);
  });
});
