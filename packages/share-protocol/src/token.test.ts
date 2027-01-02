import { describe, expect, it } from 'vitest';
import { Audience, TokenFault, audienceOk, signToken, verifyToken, type Claims } from './token';

const SECRET = 'test-secret';
const NOW = 1_700_000_000;
const claims = (over: Partial<Claims> = {}): Claims => ({ sid: 'abcdefghij', role: 'viewer', sub: 'user-1', org: 'org-1', exp: NOW + 60, ...over });

const part = (token: string, i: number) => token.split('.')[i];
const b64json = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

describe('token', () => {
  it('verifies what it signed', async () => {
    const token = await signToken(claims(), SECRET);

    expect(await verifyToken(token, SECRET, NOW)).toEqual({ ok: true, claims: claims() });
  });

  it('signs a three part HS256 token', async () => {
    const token = await signToken(claims(), SECRET);

    expect(token.split('.')).toHaveLength(3);
    expect(JSON.parse(atob(part(token, 0).replace(/-/g, '+').replace(/_/g, '/')))).toEqual({ alg: 'HS256', typ: 'JWT' });
  });

  it('matches a known HS256 vector', async () => {
    const header = b64json({ alg: 'HS256', typ: 'JWT' });
    const payload = b64json(claims());
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${header}.${payload}`)));
    const signature = btoa(String.fromCharCode(...mac)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

    expect(await signToken(claims(), SECRET)).toBe(`${header}.${payload}.${signature}`);
  });

  it('rejects a wrong secret', async () => {
    const token = await signToken(claims(), SECRET);

    expect(await verifyToken(token, 'other', NOW)).toEqual({ ok: false, fault: TokenFault.Signature });
  });

  it('rejects a tampered payload', async () => {
    const token = await signToken(claims(), SECRET);
    const forged = `${part(token, 0)}.${b64json(claims({ role: 'host' }))}.${part(token, 2)}`;

    expect(await verifyToken(forged, SECRET, NOW)).toEqual({ ok: false, fault: TokenFault.Signature });
  });

  it('rejects an expired token and accepts one second before expiry', async () => {
    const token = await signToken(claims(), SECRET);

    expect(await verifyToken(token, SECRET, NOW + 59)).toMatchObject({ ok: true });
    expect(await verifyToken(token, SECRET, NOW + 60)).toEqual({ ok: false, fault: TokenFault.Expired });
  });

  it('rejects malformed tokens', async () => {
    for (const token of ['', 'a.b', 'a.b.c.d', '..', 'not a token']) {
      expect(await verifyToken(token, SECRET, NOW)).toEqual({ ok: false, fault: TokenFault.Malformed });
    }
  });

  it('rejects another algorithm, including none', async () => {
    const none = `${b64json({ alg: 'none', typ: 'JWT' })}.${b64json(claims())}.`;
    const other = `${b64json({ alg: 'HS512', typ: 'JWT' })}.${b64json(claims())}.AAAA`;

    expect(await verifyToken(none, SECRET, NOW)).toEqual({ ok: false, fault: TokenFault.Malformed });
    expect(await verifyToken(other, SECRET, NOW)).toEqual({ ok: false, fault: TokenFault.Malformed });
  });

  it('rejects claims with a bad shape even when correctly signed', async () => {
    for (const bad of [claims({ role: 'admin' as never }), claims({ sid: 'SHORT' }), claims({ sub: '' }), claims({ org: '' }), { ...claims(), exp: 'soon' } as never]) {
      const token = await signToken(bad, SECRET);

      expect(await verifyToken(token, SECRET, NOW)).toEqual({ ok: false, fault: TokenFault.Claims });
    }
  });

  it('accepts all three roles', async () => {
    for (const role of ['host', 'editor', 'viewer'] as const) {
      expect(await verifyToken(await signToken(claims({ role }), SECRET), SECRET, NOW)).toMatchObject({ ok: true });
    }
  });

  it('carries an optional display name and rejects a non string one', async () => {
    const named = await verifyToken(await signToken(claims({ name: 'Ada' }), SECRET), SECRET, NOW);
    const bad = await verifyToken(await signToken({ ...claims(), name: 5 } as never, SECRET), SECRET, NOW);

    expect(named).toEqual({ ok: true, claims: claims({ name: 'Ada' }) });
    expect(bad).toEqual({ ok: false, fault: TokenFault.Claims });
  });

  it('carries an optional https avatar and guest marker and rejects malformed ones', async () => {
    const dressed = await verifyToken(await signToken(claims({ avatar: 'https://s.co/a.webp', guest: true }), SECRET), SECRET, NOW);
    const badAvatar = await verifyToken(await signToken({ ...claims(), avatar: 5 } as never, SECRET), SECRET, NOW);
    const badGuest = await verifyToken(await signToken({ ...claims(), guest: 'yes' } as never, SECRET), SECRET, NOW);

    expect(dressed).toEqual({ ok: true, claims: claims({ avatar: 'https://s.co/a.webp', guest: true }) });
    expect(badAvatar).toEqual({ ok: false, fault: TokenFault.Claims });
    expect(badGuest).toEqual({ ok: false, fault: TokenFault.Claims });
  });

  it('carries an optional wait marker of true only', async () => {
    const waiting = await verifyToken(await signToken(claims({ wait: true }), SECRET), SECRET, NOW);
    const badWait = await verifyToken(await signToken({ ...claims(), wait: false } as never, SECRET), SECRET, NOW);
    const strWait = await verifyToken(await signToken({ ...claims(), wait: '1' } as never, SECRET), SECRET, NOW);

    expect(waiting).toEqual({ ok: true, claims: claims({ wait: true }) });
    expect(badWait).toEqual({ ok: false, fault: TokenFault.Claims });
    expect(strWait).toEqual({ ok: false, fault: TokenFault.Claims });
  });

  it('refuses an empty secret', async () => {
    await expect(signToken(claims(), '')).rejects.toThrow();
    expect(await verifyToken('a.b.c', '', NOW)).toEqual({ ok: false, fault: TokenFault.Malformed });
  });
});

describe('keys that can rotate', () => {
  const OLD = { kid: 'k1', secret: 'old-secret' };
  const NEW = { kid: 'k2', secret: 'new-secret' };
  const headerOf = (token: string) => JSON.parse(atob(part(token, 0).replace(/-/g, '+').replace(/_/g, '/')));

  it('names the key in the header and verifies with it', async () => {
    const token = await signToken(claims(), NEW);

    expect(headerOf(token)).toEqual({ alg: 'HS256', typ: 'JWT', kid: 'k2' });
    expect(await verifyToken(token, [NEW], NOW)).toMatchObject({ ok: true });
  });

  it('still verifies a token of the previous key while both are configured', async () => {
    const token = await signToken(claims(), OLD);

    expect(await verifyToken(token, [NEW, OLD], NOW)).toMatchObject({ ok: true });
    expect(await verifyToken(token, [NEW], NOW)).toEqual({ ok: false, fault: TokenFault.Signature });
  });

  it('verifies a token with no kid against every key, which is how the old secret keeps working', async () => {
    const token = await signToken(claims(), OLD.secret);

    expect(headerOf(token)).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(await verifyToken(token, [NEW, OLD], NOW)).toMatchObject({ ok: true });
    expect(await verifyToken(token, OLD.secret, NOW)).toMatchObject({ ok: true });
  });

  it('does not let a kid pick another key than the one it names', async () => {
    const token = await signToken(claims(), { kid: 'k2', secret: OLD.secret });

    expect(await verifyToken(token, [NEW, OLD], NOW)).toEqual({ ok: false, fault: TokenFault.Signature });
  });
});

describe('what a token is for', () => {
  it('accepts the audience it names and refuses another', () => {
    expect(audienceOk(claims({ aud: Audience.Host }), Audience.Host)).toBe(true);
    expect(audienceOk(claims({ aud: Audience.Visitor }), Audience.Host)).toBe(false);
  });

  it('refuses a token with no audience', () => {
    expect(audienceOk(claims(), Audience.Visitor)).toBe(false);
  });

  it('recognises the opening audience', () => {
    expect(audienceOk(claims({ aud: Audience.Opening }), Audience.Opening)).toBe(true);
    expect(audienceOk(claims({ aud: Audience.Opening }), Audience.Visitor)).toBe(false);
  });
});
