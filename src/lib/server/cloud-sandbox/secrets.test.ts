import { describe, expect, it } from 'vitest';
import { holdBack, HeldReason } from './secrets';
import type { Change } from './save-out';

const file = (path: string, text: string): Change => ({ path, mode: '100644', base64: Buffer.from(text).toString('base64') });

describe('holding back likely secrets', () => {
  it('holds back env files but not their examples', () => {
    const { sent, held } = holdBack([file('.env', 'A=1'), file('app/.env.local', 'A=1'), file('.env.example', 'A='), file('.env.sample', 'A=')]);

    expect(held).toEqual([
      { path: '.env', reason: HeldReason.EnvFile },
      { path: 'app/.env.local', reason: HeldReason.EnvFile }
    ]);
    expect(sent.map((change) => change.path)).toEqual(['.env.example', '.env.sample']);
  });

  it.each([
    ['keys/id_rsa', 'x'],
    ['cert/site.pem', 'x'],
    ['deploy.key', 'x']
  ])('holds back the key file %s', (path, text) => {
    expect(holdBack([file(path, text)]).held[0].reason).toBe(HeldReason.KeyFile);
  });

  it.each([
    ['-----BEGIN RSA PRIVATE KEY-----\nabc'],
    ['token = "ghp_' + 'a'.repeat(36) + '"'],
    ['AWS=AKIA' + 'A'.repeat(16)],
    ['STRIPE=sk_live_' + 'a'.repeat(24)]
  ])('holds back content that looks like a secret', (text) => {
    expect(holdBack([file('src/config.ts', text)]).held).toEqual([{ path: 'src/config.ts', reason: HeldReason.Content }]);
  });

  it('sends ordinary files and deletions', () => {
    const { sent, held } = holdBack([file('src/a.ts', 'export const a = 1;'), { path: '.env', deleted: true }]);

    expect(held).toEqual([]);
    expect(sent).toHaveLength(2);
  });

  it('never puts the secret in what it reports', () => {
    const { held } = holdBack([file('src/config.ts', 'ghp_' + 'a'.repeat(36))]);

    expect(JSON.stringify(held)).not.toContain('ghp_');
  });
});
