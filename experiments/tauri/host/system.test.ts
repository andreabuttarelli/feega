import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { settingsStore } from '../../../desktop/src/main/store';
import { AlertKind } from '../../../inspect/src/host/ai/agent-alert';
import { LayoutChoice, SettingKey } from '../../../inspect/src/settings';
import { Pane, systemService, type SystemOrder } from './system';

const service = (shown: string | null = 'project-1') => {
  const data = mkdtempSync(join(tmpdir(), 'feega-system-'));
  const sent: SystemOrder[] = [];
  const reload = vi.fn();
  const system = systemService({ reload, data, store: settingsStore(data), send: (order) => sent.push(order), open: () => undefined, switchTo: () => undefined, quit: () => undefined, projects: () => [{ label: 'project-1', dir: data }], current: () => 'project-1', shown: () => shown, now: Date.now });

  return { system, sent, reload };
};

const asked = { say: 'alert' as const, label: 'project-1', alert: { kind: AlertKind.Permission, chat: 'c1', title: 'Ada needs you', text: 'Feego needs you' } };

describe('systemService', () => {
  it('opens settings in the window the person looks at, and in its own window only when there is none', () => {
    const open = service('project-1');
    const closed = service(null);

    open.system.hear({ say: 'settings' });
    closed.system.hear({ say: 'settings' });

    expect(open.sent).toEqual([{ do: 'push', label: 'project-1', event: 'settings', payload: null }]);
    expect(closed.sent).toEqual([{ do: 'open-pane', pane: Pane.Settings }]);
  });

  it('stays quiet while the shown project is focused', () => {
    const { system, sent } = service();

    system.hear({ say: 'focus', focused: true });
    system.hear(asked);

    expect(sent).toEqual([]);
  });

  it('leads a clicked alert back to its project and chat', () => {
    const { system, sent } = service();

    system.hear(asked);
    system.hear({ say: 'clicked', id: 'note-1' });

    expect(sent).toEqual([
      { do: 'notify', id: 'note-1', title: 'Ada needs you', text: 'Feego needs you' },
      { do: 'badge', count: 1 },
      { do: 'reveal', label: 'project-1' },
      { do: 'open-chat', label: 'project-1', chat: 'c1' }
    ]);
  });

  it('offers the window layout, on the new interface by default, and reloads when it changes', async () => {
    const { system, sent, reload } = service();
    const layout = () => {
      const pane = sent.findLast((order) => order.do === 'pane') as { view: { groups: { rows: { key: string; value: unknown }[] }[] } };

      return pane.view.groups.flatMap((group) => group.rows).find((row) => row.key === SettingKey.Layout)?.value;
    };

    await system.hear({ say: 'pane', pane: Pane.Settings });
    expect(layout()).toBe(LayoutChoice.Chat);

    await system.hear({ say: 'editor-setting', key: SettingKey.Notifications, value: false });
    expect(reload).not.toHaveBeenCalled();

    await system.hear({ say: 'editor-setting', key: SettingKey.Layout, value: LayoutChoice.Classic });
    expect(layout()).toBe(LayoutChoice.Classic);
    expect(reload).toHaveBeenCalledOnce();
  });
});
