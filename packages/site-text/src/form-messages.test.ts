import { describe, expect, it } from 'vitest';
import { FormMessageKind, formMessagesOf } from './form-messages';
import { applyEdits } from './apply';

const kinds = (path: string, text: string) => formMessagesOf([{ path, text }]).map((m) => [m.kind, m.text]);

describe('formMessagesOf', () => {
  it('finds zod messages as call arguments and as message keys', () => {
    const text = `import { z } from 'zod';\nexport const s = z.object({\n  name: z.string().min(1, 'Name is required'),\n  mail: z.string().email({ message: 'Enter a valid email' }),\n  age: z.number({ required_error: 'Age is required' }).refine((n) => n > 17, 'Adults only')\n});\n`;
    expect(kinds('schema.ts', text)).toEqual([
      [FormMessageKind.Validation, 'Name is required'],
      [FormMessageKind.Validation, 'Enter a valid email'],
      [FormMessageKind.Validation, 'Age is required'],
      [FormMessageKind.Validation, 'Adults only']
    ]);
  });

  it('finds yup and valibot messages', () => {
    const yup = `import * as yup from 'yup';\nconst s = yup.object({ a: yup.string().required('Pick one').matches(/^a/, 'Must start with a') });\n`;
    const valibot = `import * as v from 'valibot';\nconst s = v.object({ a: v.pipe(v.string(), v.minLength(3, 'Too short')) });\n`;
    expect(kinds('a.ts', yup).map(([, t]) => t)).toEqual(['Pick one', 'Must start with a']);
    expect(kinds('b.ts', valibot).map(([, t]) => t)).toEqual(['Too short']);
  });

  it('finds react-hook-form rules', () => {
    const text = `import { useForm } from 'react-hook-form';\nconst a = <input {...register('email', { required: 'Email is required', minLength: { value: 3, message: 'Too short' } })} placeholder="you@site.com" />;\n`;
    expect(kinds('a.tsx', text)).toEqual([
      [FormMessageKind.Validation, 'Email is required'],
      [FormMessageKind.Validation, 'Too short'],
      [FormMessageKind.Placeholder, 'you@site.com']
    ]);
  });

  it('ignores messages in a file that validates nothing', () => {
    expect(kinds('a.ts', `const x = { message: 'Hello there' };\nthrow new Error('boom');\n`)).toEqual([]);
  });

  it('finds labels, submit buttons and success texts in a form', () => {
    const text = `<form data-netlify="true">\n  <label for="n">Your name</label>\n  <input id="n" placeholder="Jane Doe">\n  <button type="submit">Send message</button>\n</form>\n{state.succeeded && <p>Thanks for writing</p>}\n`;
    expect(kinds('a.tsx', text)).toEqual([
      [FormMessageKind.Label, 'Your name'],
      [FormMessageKind.Placeholder, 'Jane Doe'],
      [FormMessageKind.Submit, 'Send message'],
      [FormMessageKind.Success, 'Thanks for writing']
    ]);
  });

  it('leaves a plain button and ordinary text alone', () => {
    const text = `<form>\n  <button type="button">Cancel</button>\n  <p>Fill in everything</p>\n</form>\n`;
    expect(kinds('a.tsx', text)).toEqual([]);
  });

  it('finds a success text kept in a key', () => {
    expect(kinds('a.ts', `const copy = { successMessage: 'You are on the list' };\n`)).toEqual([[FormMessageKind.Success, 'You are on the list']]);
  });

  it('counts how many places share a message', () => {
    const text = `import { z } from 'zod';\nz.string().min(1, 'Required'); z.string().email('Required');\n`;
    expect(formMessagesOf([{ path: 'a.ts', text }]).map((m) => m.places)).toEqual([2, 2]);
  });

  it('every message it finds can be written back by the editor', () => {
    const source = { path: 'a.ts', text: `import { z } from 'zod';\nz.string().min(1, 'Name is required');\n` };
    const [found] = formMessagesOf([source]);
    const out = applyEdits([source], [{ file: found.file, before: found.text, after: 'Tell us your name', occurrence: found.occurrence }]);
    expect(out.ok && out.files[0].text).toContain(`min(1, 'Tell us your name')`);
  });

  it('writes a placeholder back', () => {
    const source = { path: 'a.html', text: '<form><input placeholder="Your name"></form>\n' };
    const [found] = formMessagesOf([source]);
    const out = applyEdits([source], [{ file: found.file, before: found.text, after: 'Full name', occurrence: found.occurrence }]);
    expect(out.ok && out.files[0].text).toBe('<form><input placeholder="Full name"></form>\n');
  });
});
