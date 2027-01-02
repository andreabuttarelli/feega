import { describe, expect, it } from 'vitest';
import { openTurn, sealTurn, type TurnAad } from './seal';

const SECRET = 'super-secret-cloud-chats-key';
const OTHER_SECRET = 'other-secret-cloud-chats-key';

const AAD: TurnAad = {
  projectId: '11111111-1111-4111-8111-111111111111',
  chatId: '22222222-2222-4222-8222-222222222222',
  mid: 'msg-1',
  role: 'user'
};

describe('cloud chat sealing', () => {
  it('roundtrips plaintext with a v1 base64url envelope', () => {
    const sealed = sealTurn('hello world', SECRET, AAD);

    expect(sealed.startsWith('v1.')).toBe(true);
    expect(sealed).not.toContain('hello world');
    expect(openTurn(sealed, SECRET, AAD)).toBe('hello world');
  });

  it('fails with a different secret', () => {
    const sealed = sealTurn('secret turn', SECRET, AAD);

    expect(() => openTurn(sealed, OTHER_SECRET, AAD)).toThrow();
  });

  it('fails when project id differs', () => {
    const sealed = sealTurn('secret turn', SECRET, AAD);

    expect(() => openTurn(sealed, SECRET, { ...AAD, projectId: '33333333-3333-4333-8333-333333333333' })).toThrow();
  });

  it('fails when ciphertext is copied to another chat', () => {
    const sealed = sealTurn('secret turn', SECRET, AAD);

    expect(() => openTurn(sealed, SECRET, { ...AAD, chatId: '44444444-4444-4444-8444-444444444444' })).toThrow();
  });

  it('fails when mid or role differs', () => {
    const sealed = sealTurn('secret turn', SECRET, AAD);

    expect(() => openTurn(sealed, SECRET, { ...AAD, mid: 'msg-2' })).toThrow();
    expect(() => openTurn(sealed, SECRET, { ...AAD, role: 'assistant' })).toThrow();
  });

  it('fails on tampered, unversioned, or truncated values', () => {
    const sealed = sealTurn('secret turn', SECRET, AAD);
    const tampered = sealed.slice(0, -1) + (sealed.endsWith('A') ? 'B' : 'A');

    expect(() => openTurn(tampered, SECRET, AAD)).toThrow();
    expect(() => openTurn('v0.' + sealed.slice(3), SECRET, AAD)).toThrow();
    expect(() => openTurn('v1.short', SECRET, AAD)).toThrow();
  });
});
