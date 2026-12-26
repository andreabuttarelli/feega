import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { settingsStore } from '../../../desktop/src/main/store';
import { AlertKind } from '../../../inspect/src/host/ai/agent-alert';
import { systemService, type SystemOrder } from './system';

const service = () => {
  const data = mkdtempSync(join(tmpdir(), 'feega-system-'));
  const sent: SystemOrder[] = [];
  const system = systemService({ data, store: settingsStore(data), send: (order) => sent.push(order), open: () => undefined, switchTo: () => undefined, quit: () => undefined, projects: () => [{ label: 'project-1', dir: data }], current: () => 'project-1', now: Date.now });

  return { system, sent };
};

const asked = { say: 'alert' as const, label: 'project-1', alert: { kind: AlertKind.Permission, chat: 'c1', text: 'Feego needs you' } };

describe('systemService', () => {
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
      { do: 'notify', id: 'note-1', text: 'Feego needs you' },
      { do: 'badge', count: 1 },
      { do: 'reveal', label: 'project-1' },
      { do: 'open-chat', label: 'project-1', chat: 'c1' }
    ]);
  });
});
