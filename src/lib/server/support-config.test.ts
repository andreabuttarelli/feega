import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

const { supportEmail, senderEmailDomain } = await import('./support-config');
const { defaultSender } = await import('./email');

describe('sender addresses', () => {
  it('answers support on support@feega.app', () => {
    expect(supportEmail()).toBe('support@feega.app');
  });

  it('sends from no-reply@feega.app', () => {
    expect(senderEmailDomain()).toBe('feega.app');
    expect(defaultSender()).toBe('Feega <no-reply@feega.app>');
  });
});
