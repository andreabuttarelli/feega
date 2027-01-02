import { describe, expect, it } from 'vitest';
import { EDITOR_NOT_YET } from '../../../../packages/share-protocol/src/visitor';
import { EditorGate, editorGateOf } from './editor-gate';
import { Audience, TokenCheck, verifyToken } from './token';

const SID = 'abcdefghij';
const SECRET = 'relay-secret';
const USER = 'ada';
const ORG = 'org-1';
const NOW = new Date('2026-12-30T10:00:00Z');
const ORIGIN = `https://${SID}.localhost:8787`;

const probe = (fetch: typeof globalThis.fetch) => editorGateOf({ sid: SID, origin: ORIGIN, secret: SECRET, userId: USER, orgId: ORG, now: NOW, fetch });

describe('whether a computer lets its editor open', () => {
  it('is open when the editor page answers', async () => {
    expect(await probe(async () => new Response('<html></html>', { status: 200 }))).toBe(EditorGate.Open);
  });

  it('says the phone icon was not clicked when the computer refuses the page', async () => {
    expect(await probe(async () => new Response(EDITOR_NOT_YET, { status: 502 }))).toBe(EditorGate.NotYet);
  });

  it('says the computer is offline when the relay answers 503', async () => {
    expect(await probe(async () => new Response('the host is offline', { status: 503 }))).toBe(EditorGate.Offline);
  });

  it('is unreachable when nothing answers in time or the answer is not one of the door rules', async () => {
    expect(await probe(async () => Promise.reject(new Error('timed out')))).toBe(EditorGate.Unreachable);
    expect(await probe(async () => new Response('boom', { status: 500 }))).toBe(EditorGate.Unreachable);
    expect(await probe(async () => new Response('other', { status: 502 }))).toBe(EditorGate.Unreachable);
  });

  it('asks as the owner with a short signed visitor cookie for this computer', async () => {
    const seen: { url?: string; cookie?: string }[] = [];
    await probe(async (url, init) => {
      seen.push({ url: String(url), cookie: new Headers(init?.headers).get('cookie') ?? undefined });

      return new Response('', { status: 200 });
    });

    const token = seen[0].cookie?.replace('__Host-feega_visit=', '') ?? '';
    const verdict = await verifyToken(token, SECRET, NOW.getTime());
    expect(seen[0].url).toBe(`${ORIGIN}/`);
    expect(verdict).toMatchObject({ check: TokenCheck.Valid, claims: { sid: SID, sub: USER, org: ORG, aud: Audience.Visitor } });
  });
});
