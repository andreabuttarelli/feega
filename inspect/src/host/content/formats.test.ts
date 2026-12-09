import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { fileEdits } from '../file-edits';
import { agencyContent } from './agency-content';
import { Editability } from './editability';

const FIXTURES = fileURLToPath(new URL('../../../test/fixtures/', import.meta.url));

const copied = (name: string) => {
  const root = mkdtempSync(join(tmpdir(), 'format-'));
  cpSync(join(FIXTURES, name), root, { recursive: true, filter: (path) => !/(^|\/)(node_modules|\.next|\.svelte-kit)(\/|$)/.test(path) && !path.endsWith('src/lib/paraglide') });

  return root;
};

const at = (root: string, file: string, needle: string) => {
  const lines = readFileSync(join(root, file), 'utf8').split('\n');
  const index = lines.findIndex((line) => line.includes(needle));

  return `${file}:${index + 1}:${lines[index].indexOf('<') + 1}`;
};

const NEXT_PAGE = 'app/[locale]/page.tsx';
const SVELTE_PAGE = 'src/routes/+page.svelte';
const IT = { lang: 'it', route: '/it' };

const probeOf = (root: string) => agencyContent({ root, edits: { structure: async () => ({ ok: false, reason: '' }), attribute: async () => ({ ok: false, reason: '' }) } });

describe('formatted values in the editor host', () => {
  it('names the price, the currency and the language, and makes the literal editable', async () => {
    const root = copied('next-intl-app');
    const probe = await probeOf(root).probe(at(root, NEXT_PAGE, 'data-price'), 1, IT);

    expect(probe).toMatchObject({ editability: Editability.Text, format: { description: 'price · EUR · it', value: '1299', currency: 'EUR', kind: 'currency' } });
  });

  it('names a date in a svelte page too', async () => {
    const root = copied('sveltekit-paraglide');
    const probe = await probeOf(root).probe(at(root, SVELTE_PAGE, 'data-date'), 1, IT);

    expect(probe).toMatchObject({ format: { description: 'date · it', value: '2026-12-09', options: { dateStyle: 'long' } } });
  });

  it('writes the new value, currency and option into the source and nothing else', async () => {
    const root = copied('next-intl-app');
    const before = readFileSync(join(root, NEXT_PAGE), 'utf8');
    const place = at(root, NEXT_PAGE, 'data-price');
    const out = await fileEdits(root).edit({ at: place, prop: LiveProp.Text, value: '', format: { value: '49.9', currency: 'USD' }, locale: IT });

    expect(out.ok).toBe(true);
    expect(readFileSync(join(root, NEXT_PAGE), 'utf8')).toBe(before.replace('format.number(1299, { style: \'currency\', currency: \'EUR\' })', 'format.number(49.9, { style: \'currency\', currency: \'USD\' })'));
  });

  it('refuses a value that is not a number and leaves the file alone', async () => {
    const root = copied('next-intl-app');
    const before = readFileSync(join(root, NEXT_PAGE), 'utf8');
    const out = await fileEdits(root).edit({ at: at(root, NEXT_PAGE, 'data-price'), prop: LiveProp.Text, value: '', format: { value: 'abc' }, locale: IT });

    expect(out).toMatchObject({ ok: false, reason: 'Type a number' });
    expect(readFileSync(join(root, NEXT_PAGE), 'utf8')).toBe(before);
  });

  it('locks a value that comes from a variable and says so', async () => {
    const root = copied('next-intl-app');
    const file = join(root, NEXT_PAGE);
    writeFileSync(file, readFileSync(file, 'utf8').replace('format.number(1299,', 'format.number(product.price,'));
    const probe = await probeOf(root).probe(at(root, NEXT_PAGE, 'data-price'), 1, IT);

    expect(probe.format).toBeUndefined();
    expect(probe.formatHint).toContain('product.price');
    expect(probe.hint).toContain('product.price');
    expect(probe.editability).not.toBe(Editability.Text);
  });
});
