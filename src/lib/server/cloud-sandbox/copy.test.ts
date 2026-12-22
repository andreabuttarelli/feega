import { describe, expect, it } from 'vitest';
import { COPY_CHUNK_CHARS, COPY_MAX_BYTES, COPY_TTL_MS, copyOut, memoryCopies } from './copy';

const NOW = Date.UTC(2026, 11, 22);

function box(bytes: Buffer, sizeOverride?: number) {
  const calls: string[] = [];
  const base64 = bytes.toString('base64');
  const run = async (script: string): Promise<string> => {
    calls.push(script);
    if (script.includes('tar czf')) {
      return String(sizeOverride ?? bytes.length);
    }

    const cut = script.match(/cut -c(\d+)-(\d+)/);

    return cut ? base64.slice(Number(cut[1]) - 1, Number(cut[2])) : '';
  };

  return { run, calls };
}

const ask = (run: (script: string) => Promise<string>, store = memoryCopies()) => ({ run, store, orgId: 'org-1', projectId: 'p1', nowMs: NOW });

describe('the private copy', () => {
  it('stores the archive under the org and project, kept for 14 days, with a signed link', async () => {
    const bytes = Buffer.from('tarball bytes');
    const store = memoryCopies();
    const result = await copyOut(ask(box(bytes).run, store));

    expect(result).toMatchObject({ ok: true, bytes: bytes.length, expiresAtMs: NOW + COPY_TTL_MS });
    expect(result.ok && result.path).toBe(`org-1/p1/${NOW}.tgz`);
    expect(store.held.get(`org-1/p1/${NOW}.tgz`)).toEqual(bytes);
  });

  it('reads an archive larger than one chunk back whole', async () => {
    const bytes = Buffer.alloc(COPY_CHUNK_CHARS, 9);
    const store = memoryCopies();
    await copyOut(ask(box(bytes).run, store));

    expect(store.held.values().next().value).toEqual(bytes);
  });

  it('leaves out env and key files and removes its temporary archive', async () => {
    const { run, calls } = box(Buffer.from('x'));
    await copyOut(ask(run));

    expect(calls[0]).toContain('grep -zvE');
    expect(calls[0]).toContain('.env');
    expect(calls.at(-1)).toContain('rm -f');
  });

  it('refuses an archive over the limit and stores nothing', async () => {
    const store = memoryCopies();
    const result = await copyOut(ask(box(Buffer.from('x'), COPY_MAX_BYTES + 1).run, store));

    expect(result.ok).toBe(false);
    expect(store.held.size).toBe(0);
  });

  it('fails plainly when the machine cannot be read', async () => {
    const result = await copyOut(ask(async () => { throw new Error('gone'); }));

    expect(result).toMatchObject({ ok: false });
  });

  it('fails when the store refuses', async () => {
    const store = memoryCopies();
    store.put = async () => { throw new Error('storage down'); };

    expect((await copyOut(ask(box(Buffer.from('x')).run, store))).ok).toBe(false);
  });
});
