import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createVariant, listVariants } from '../../../packages/source-map/src/variants-store';
import { LiveProp } from '@feega/live-edit/live-fields';
import { PageTarget } from '@feega/live-edit/page-rule';
import { ToHost, ToView, type EditAsk, type HostMessage, type ViewMessage } from '../messages';
import { SettingKey } from '../settings';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'feega-page-variants-'));
  mkdirSync(join(root, 'src/layouts'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'src/layouts/Layout.astro'), '<html><body><slot /></body></html>\n');
  const sent: ViewMessage[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({ [SettingKey.PreviewUnknown]: false }),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);
  return { sent, send: (ask: EditAsk) => deliver({ kind: ToHost.Edit, ask }), ask: (m: HostMessage) => deliver(m), root };
}

const shown = (sent: ViewMessage[]) => sent.filter((m) => m.kind === ToView.PageVariants) as Extract<ViewMessage, { kind: ToView.PageVariants }>[];

describe('page variants through the session', () => {
  it('says variants are unavailable while no app is running, and creates nothing', async () => {
    const { sent, ask, root } = setup();

    await ask({ kind: ToHost.PageVariantNew, name: 'Bold', route: '/' });

    expect(shown(sent).at(-1)).toMatchObject({ view: { supported: false, rows: [] }, refused: expect.stringContaining('not available') });
    expect(existsSync(join(root, '.feega/variants'))).toBe(false);
  });

  it('answers a list request with the current view', async () => {
    const { sent, ask } = setup();

    await ask({ kind: ToHost.PageVariantsList });

    expect(shown(sent).at(-1)?.view).toEqual({ rows: [], active: null, supported: false });
  });

  it('shares a variant from the menu through to the store and answers with the new view', async () => {
    const { sent, ask, root } = setup();
    await createVariant(root, { name: 'Bold', routes: ['/'] });

    await ask({ kind: ToHost.PageVariantShare, id: 'bold', shared: true });

    expect((await listVariants(root))[0].shared).toBe(true);
    expect(shown(sent).at(-1)?.refused).toBeUndefined();
  });

  it('says so when the variant to share is gone', async () => {
    const { sent, ask } = setup();

    await ask({ kind: ToHost.PageVariantShare, id: 'gone', shared: true });

    expect(shown(sent).at(-1)?.refused).toBe('unknown variant');
  });

  it('refreshes the list on its own when a variant lands in the folder', async () => {
    const { sent, root } = setup();

    await createVariant(root, { name: 'Pulled', routes: ['/'], shared: true });

    await vi.waitFor(() => expect(shown(sent).length).toBeGreaterThan(0));
  });
});
