import { describe, expect, it } from 'vitest';
import { phoneHears, phoneMayHear, phoneMaySay, phoneSays } from './phone-standing';

describe('OpenCode key on the phone gate', () => {
  it('passes plan actions and the key for opencode', () => {
    for (const kind of ['plan-start', 'plan-cancel', 'plan-leave']) {
      expect(phoneSays({ kind, agent: 'opencode', extra: true })).toEqual({ kind, agent: 'opencode' });
    }
    expect(phoneMaySay('plan-code')).toBe(true);
    expect(phoneSays({ kind: 'plan-code', agent: 'opencode', code: 'sk-person-key-123456' })).toEqual({
      kind: 'plan-code',
      agent: 'opencode',
      code: 'sk-person-key-123456'
    });
  });

  it('passes known provider on plan-code and plan-leave and refuses unknown provider', () => {
    expect(phoneSays({ kind: 'plan-code', agent: 'opencode', code: 'sk-ant-123456', provider: 'anthropic' })).toEqual({
      kind: 'plan-code',
      agent: 'opencode',
      code: 'sk-ant-123456',
      provider: 'anthropic'
    });
    expect(phoneSays({ kind: 'plan-leave', agent: 'opencode', provider: 'anthropic' })).toEqual({
      kind: 'plan-leave',
      agent: 'opencode',
      provider: 'anthropic'
    });
    expect(phoneSays({ kind: 'plan-code', agent: 'opencode', code: 'sk-ant-123456', provider: 'evil-provider' })).toBeNull();
    expect(phoneSays({ kind: 'plan-leave', agent: 'opencode', provider: 'evil-provider' })).toBeNull();
  });

  it('sends a plan row with way key and providers and drops anything else', () => {
    const providers = [{ id: 'opencode-go', label: 'OpenCode Go', url: 'https://opencode.ai/auth', connected: true }];
    const row = { agent: 'opencode', label: 'OpenCode', way: 'key', state: 'waiting', url: 'https://opencode.ai/auth', code: null, problem: null, providers };

    expect(phoneMayHear('plans')).toBe(true);
    expect(JSON.parse(phoneHears(JSON.stringify({ kind: 'plans', plans: [{ ...row, key: 'secret', providers: [{ ...providers[0], key: 'secret' }] }] }))!)).toEqual({
      kind: 'plans',
      plans: [row]
    });
  });
});
