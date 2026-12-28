import { describe, expect, it } from 'vitest';
import { AcpId } from './acp-agents';
import { loginByUse } from './login-billing';

describe('login billing', () => {
  it('is by use when the CLI says it is signed in with an API key', async () => {
    expect(await loginByUse(AcpId.Codex, async () => 'Logged in using an API key - sk-***')).toBe(true);
    expect(await loginByUse(AcpId.Codex, async () => 'Logged in using ChatGPT')).toBe(false);
  });

  it('asks only providers that have a status command', async () => {
    expect(await loginByUse(AcpId.Gemini, async () => 'api key')).toBe(false);
  });
});
