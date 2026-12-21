import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Format, TOLERANCE_S, Verdict, checkHook, secretFor, signFeega } from './hook-signature';

const SECRET = 'whsec_test';
const NOW = 1_800_000_000_000;
const SECONDS = NOW / 1000;
const BODY = '{"plan":"pro"}';

const feega = (patch: Record<string, string> = {}, body = BODY) => new Headers({ 'x-feega-timestamp': String(SECONDS), 'x-feega-signature': signFeega(SECRET, String(SECONDS), body), ...patch });

const github = (patch: Record<string, string> = {}, body = BODY) =>
  new Headers({ 'x-hub-signature-256': `sha256=${createHmac('sha256', SECRET).update(body).digest('hex')}`, 'x-github-event': 'issues', 'x-github-delivery': 'd-1', ...patch });

const check = (headers: Headers, body = BODY, secret = SECRET) => checkHook({ secret, headers, body, now: NOW });

describe('hook signature', () => {
  it('accepts a Feega signature over the timestamp and the body', async () => {
    expect(await check(feega())).toMatchObject({ verdict: Verdict.Accepted, format: Format.Feega });
  });

  it('rejects a body that was changed after signing', async () => {
    expect((await check(feega(), '{"plan":"free"}')).verdict).toBe(Verdict.Forged);
  });

  it('rejects a signature made with another secret', async () => {
    expect((await check(feega(), BODY, 'whsec_other')).verdict).toBe(Verdict.Forged);
  });

  it('rejects a replay outside the time window, even with a valid signature', async () => {
    const old = String(SECONDS - TOLERANCE_S - 1);

    expect((await check(feega({ 'x-feega-timestamp': old, 'x-feega-signature': signFeega(SECRET, old, BODY) }))).verdict).toBe(Verdict.Stale);
  });

  it('a Feega signature is the key a replay is recognised by', async () => {
    const first = await check(feega());
    const again = await check(feega());

    expect(first).toMatchObject({ dedupe: expect.any(String) });
    expect(again).toEqual(first);
  });

  it('rejects an unsigned request and a timestamp that is not a number', async () => {
    expect((await check(new Headers())).verdict).toBe(Verdict.Unsigned);
    expect((await check(feega({ 'x-feega-timestamp': 'soon' }))).verdict).toBe(Verdict.Forged);
  });

  it('accepts a GitHub signature and keys it by the delivery id', async () => {
    expect(await check(github())).toEqual({ verdict: Verdict.Accepted, format: Format.Github, dedupe: 'd-1', event: 'issues' });
  });

  it('rejects a GitHub request that has no delivery id, because it could be replayed', async () => {
    expect((await check(github({ 'x-github-delivery': '' }))).verdict).toBe(Verdict.Unsigned);
  });

  it('rejects a forged GitHub signature', async () => {
    expect((await check(github({ 'x-hub-signature-256': 'sha256=00' }))).verdict).toBe(Verdict.Forged);
  });

  it('derives one secret per hook, none of them readable from another', () => {
    expect(secretFor('key', 'hk_a')).toMatch(/^whsec_/);
    expect(secretFor('key', 'hk_a')).not.toBe(secretFor('key', 'hk_b'));
    expect(secretFor('key', 'hk_a')).not.toBe(secretFor('other', 'hk_a'));
  });
});
