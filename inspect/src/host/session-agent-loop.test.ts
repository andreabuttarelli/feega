import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { localTools } from '../../../npx/src/mcp/local-tools';
import type { ViewMessage } from '../messages';
import { editorRegistry } from './local-bridge/editors';
import { publishLocalTo } from './local-bridge/publish';
import { memoryAccountStore } from './account';
import type { Platform } from './platform';
import { inspectSession } from './session';

async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'feega-loop-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'src/app.css'), ':root { --brand: #ff6a1a; }\n');
  const registry = editorRegistry({ dir: mkdtempSync(join(tmpdir(), 'feega-reg-')), alive: () => true });
  const platform = { account: memoryAccountStore(),
    version: '1',
    launcher: '',
    send: (_: ViewMessage) => undefined,
    receive: () => undefined,
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    localBridge: publishLocalTo(registry)
  } as unknown as Platform;
  const session = inspectSession(platform, dir);
  await new Promise((resolve) => setTimeout(resolve, 50));

  return { session, tools: localTools({ registry, send: fetch, cwd: dir, git: async () => '', cloud: 'http://localhost:4700' }) };
}

describe('the design loop through the real editor session', () => {
  it('feega_look reaches the session and says the dev server is not running', async () => {
    const { session, tools } = await setup();

    await expect(tools.feega_look.run({ route: '/', device: 'phone' })).rejects.toThrow('The dev server is not running');
    await session.stop();
  });

  it('feega_check reaches the session and reports each route it could not open', async () => {
    const { session, tools } = await setup();

    const out = (await tools.feega_check.run({ route: '/' })) as { check: { issues: { kind: string; message: string }[] } };

    expect(out.check.issues).toEqual([expect.objectContaining({ kind: 'unreachable', message: expect.stringContaining('dev server is not running') })]);
    await session.stop();
  });

  it('feega_compare refuses a variant the session does not know', async () => {
    const { session, tools } = await setup();

    await expect(tools.feega_compare.run({ variant: 'ghost' })).rejects.toThrow('No variant ghost');
    await session.stop();
  });

  it('feega_design_brief reads the tokens of the project the session edits', async () => {
    const { session, tools } = await setup();

    const brief = (await tools.feega_design_brief.run({})) as { colours: { token: string }[] };

    expect(brief.colours.map((c) => c.token)).toEqual(['--brand']);
    await session.stop();
  });
});
