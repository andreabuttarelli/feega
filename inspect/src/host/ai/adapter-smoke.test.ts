import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { smokeTest } from './adapter-smoke';

const FAKE = fileURLToPath(new URL('./fake-acp-agent.mjs', import.meta.url));

describe('the adapter smoke test', () => {
  it('passes for an agent that starts, initializes and lists models', async () => {
    expect(await smokeTest({ command: process.execPath, args: [FAKE] })).toBe(true);
  });

  it('fails for an agent that lists no model', async () => {
    expect(await smokeTest({ command: process.execPath, args: [FAKE], env: { FAKE_MODELS: '[]' } })).toBe(false);
  });

  it('fails for a command that exits at once', async () => {
    expect(await smokeTest({ command: process.execPath, args: ['-e', 'process.exit(1)'] })).toBe(false);
  });

  it('fails for a command that does not exist', async () => {
    expect(await smokeTest({ command: '/nowhere/agent', args: [] })).toBe(false);
  });
});
