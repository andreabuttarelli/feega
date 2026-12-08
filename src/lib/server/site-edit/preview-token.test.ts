import { describe, expect, it } from 'vitest';
import { openPreview, signPreview } from './preview-token';

const LOOK = { origin: 'https://cliente.com', route: '/about' };

describe('preview tokens', () => {
  it('opens a fresh token', () => {
    expect(openPreview(signPreview(LOOK, 'secret', 1000), 'secret', 2000)).toEqual(LOOK);
  });

  it('refuses another secret, a tampered body and an old token', () => {
    const token = signPreview(LOOK, 'secret', 1000);
    const [body, sign] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ ...LOOK, origin: 'http://169.254.169.254', exp: 99999999999 })).toString('base64url')}.${sign}`;

    expect(openPreview(token, 'other', 2000)).toBeNull();
    expect(openPreview(forged, 'secret', 2000)).toBeNull();
    expect(openPreview(`${body}.`, 'secret', 2000)).toBeNull();
    expect(openPreview(token, 'secret', 1000 + 11 * 60 * 1000)).toBeNull();
    expect(openPreview('garbage', 'secret')).toBeNull();
  });
});
