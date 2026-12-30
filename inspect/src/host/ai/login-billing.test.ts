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

  it('forwards the given environment to the status runner', async () => {
    let seen: NodeJS.ProcessEnv | undefined;
    const cleaned = { PATH: '/usr/bin', BROWSER: '/bin/true' };

    const result = await loginByUse(AcpId.Codex, async (_bin, _args, env) => {
      seen = env;

      return 'Logged in using ChatGPT';
    }, cleaned);

    expect(result).toBe(false);
    expect(seen).toBe(cleaned);
  });
});
