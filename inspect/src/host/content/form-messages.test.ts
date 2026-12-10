import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formMessageWritten, formMessagesIn } from './form-messages';

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'feega-forms-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/schema.ts'), `import { z } from 'zod';\nexport const s = z.string().min(1, 'Name is required');\n`);
  writeFileSync(join(dir, 'src/Form.tsx'), `export const F = () => <form><input placeholder="Your name" /><button type="submit">Send</button></form>;\n`);
  writeFileSync(join(dir, 'src/readme.md'), 'Plain text\n');
  return dir;
}

describe('formMessagesIn', () => {
  it('lists the form messages of every source file', async () => {
    const found = await formMessagesIn(project());

    expect(found.map((m) => [m.file, m.kind, m.text])).toEqual([
      ['src/Form.tsx', 'placeholder', 'Your name'],
      ['src/Form.tsx', 'submit', 'Send'],
      ['src/schema.ts', 'validation', 'Name is required']
    ]);
  });
});

describe('formMessageWritten', () => {
  it('changes the message in its file', async () => {
    const dir = project();
    const out = await formMessageWritten(dir, [{ file: 'src/schema.ts', before: 'Name is required', after: 'Tell us your name', occurrence: 0 }]);

    expect(out.ok && out.changes[0].after).toContain(`'Tell us your name'`);
    expect(readFileSync(join(dir, 'src/schema.ts'), 'utf8')).toContain('Name is required');
  });

  it('says why a message cannot be written', async () => {
    const out = await formMessageWritten(project(), [{ file: 'src/schema.ts', before: 'Gone', after: 'x', occurrence: 0 }]);

    expect(out.ok).toBe(false);
  });
});
