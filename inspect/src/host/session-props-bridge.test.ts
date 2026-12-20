import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { HostMessage, ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import type { BridgeState } from './local-bridge/server';
import type { Platform } from './platform';
import { inspectSession } from './session';

const CARD = 'type Props = {\n  /** @min 1 */\n  count?: number;\n  size?: "sm" | "lg";\n  /** @hidden */\n  secret?: string;\n};\nexport default function Card({ count = 1, size = "sm" }: Props) { return <div>{count}{size}</div>; }\n';
const HOME = 'import Card from "./Card";\n\nexport default () => (\n  <main>\n    <Card size="sm" />\n  </main>\n);\n';

async function setup() {
  const root = mkdtempSync(join(tmpdir(), 'feega-prop-bridge-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'src/Card.tsx'), CARD);
  writeFileSync(join(root, 'src/Home.tsx'), HOME);
  let handle: (m: HostMessage) => unknown = () => undefined;
  const published: BridgeState[] = [];
  const platform = {
    account: memoryAccountStore(),
    send: (_m: ViewMessage) => undefined,
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({ [SettingKey.SyncSelection]: false }),
    watchFiles: () => ({ dispose: () => undefined }),
    localBridge: async (_root: string, state: BridgeState) => (published.push(state), { touch: () => undefined, stop: async () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);
  await new Promise((resolve) => setImmediate(resolve));

  return { props: () => published[0].props!, home: () => readFileSync(join(root, 'src/Home.tsx'), 'utf8') };
}

const USAGE = 'src/Home.tsx:4:3';

describe('the props the agent can set', () => {
  it('lists the settable controls of a component with their hints', async () => {
    const { props } = await setup();

    const out = await props().controls('src/Card.tsx');

    expect(out.ok ? out.controls.map((c) => [c.name, c.min]) : out).toEqual([['count', 1], ['size', undefined]]);
  });

  it('writes a valid value into the instance on the page', async () => {
    const { props, home } = await setup();

    const out = await props().set({ component: 'src/Card.tsx', usage: USAGE, set: { size: 'lg', count: 3 } });

    expect(out).toEqual({ ok: true, set: ['size', 'count'], removed: [] });
    expect(home()).toContain('size="lg"');
    expect(home()).toContain('count={3}');
  });

  it('removes a prop to bring back its default', async () => {
    const { props, home } = await setup();

    await props().set({ component: 'src/Card.tsx', usage: USAGE, remove: ['size'] });

    expect(home()).not.toContain('size=');
  });

  it('refuses a value the UI could not produce and writes nothing', async () => {
    const { props, home } = await setup();

    const out = await props().set({ component: 'src/Card.tsx', usage: USAGE, set: { size: 'xl', count: 0 } });

    expect(out).toEqual({ ok: false, errors: ['size: use one of sm, lg', 'count: the number must be between 1 and any'] });
    expect(home()).toBe(HOME);
  });
});
