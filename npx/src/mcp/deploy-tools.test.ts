import { describe, expect, it } from 'vitest';
import { deployTools } from './deploy-tools';

describe('the deploy tools', () => {
  it('read and write the deploy script through the editor of the project', async () => {
    const calls: unknown[] = [];
    const tools = deployTools(async (path, project, body) => (calls.push({ path, project, body }), { ok: 1 }));

    await tools.feega_deploy_get.run({});
    await tools.feega_deploy_set.run({ script: 'echo hi', project: '/p' });

    expect(calls).toEqual([
      { path: '/deploy/script', project: undefined, body: undefined },
      { path: '/deploy/set', project: '/p', body: { script: 'echo hi' } }
    ]);
  });

  it('turns an editor error into a tool failure', async () => {
    const tools = deployTools(async () => ({ error: 'Send the script as text.' }));

    await expect(tools.feega_deploy_set.run({ script: '' })).rejects.toThrow('Send the script as text.');
  });
});
