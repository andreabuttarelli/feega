import { describe, expect, it } from 'vitest';
import { cloudSave } from './cloud-save';

const answer = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('saving from the editor inside a cloud machine', () => {
  it('posts the project to the Feega save route', async () => {
    let seen: { url: string; body: string } | null = null;
    const send = (async (url: string, init: RequestInit) => ((seen = { url, body: String(init.body) }), new Response(JSON.stringify({ ok: true, branch: 'feega/x' })))) as unknown as typeof fetch;
    await cloudSave('p1', send);

    expect(seen).toEqual({ url: '/api/cloud/sandbox/save', body: JSON.stringify({ project: 'p1' }) });
  });

  it('says which branch the work went to', async () => {
    expect(await cloudSave('p1', answer(200, { ok: true, branch: 'feega/x' }))).toEqual({ ok: true, text: 'Saved to GitHub on feega/x.' });
  });

  it('says there was nothing to save', async () => {
    expect(await cloudSave('p1', answer(200, { ok: true, error: 'nothing', message: 'Nothing to save.' }))).toEqual({ ok: true, text: 'Nothing to save.' });
  });

  it('gives the plain refusal from the server, never a gh command', async () => {
    const reply = await cloudSave('p1', answer(409, { ok: false, error: 'no-write', message: 'Feega cannot write to this repo.' }));

    expect(reply).toEqual({ ok: false, text: 'Feega cannot write to this repo.' });
  });

  it('says it could not reach Feega when the call fails', async () => {
    const reply = await cloudSave('p1', (async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch);

    expect(reply).toEqual({ ok: false, text: 'Could not reach Feega. Try again.' });
  });

  it('asks for a pull request and gives its address', async () => {
    let body = '';
    const send = (async (_url: string, init: RequestInit) => ((body = String(init.body)), new Response(JSON.stringify({ ok: true, branch: 'feega/x', pullUrl: 'https://github.com/acme/site/pull/7' })))) as unknown as typeof fetch;
    const reply = await cloudSave('p1', send, { pull: true });

    expect(JSON.parse(body)).toEqual({ project: 'p1', pull: true });
    expect(reply).toEqual({ ok: true, text: 'Pull request opened on feega/x.', url: 'https://github.com/acme/site/pull/7' });
  });

  it('says the pull request failed while the work is saved', async () => {
    const reply = await cloudSave('p1', answer(200, { ok: true, branch: 'feega/x', pullUrl: null, pullError: 'A pull request is already open.' }), { pull: true });

    expect(reply).toEqual({ ok: true, text: 'Saved on feega/x. A pull request is already open.' });
  });
});
