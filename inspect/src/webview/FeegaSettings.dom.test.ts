import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type ChangeRow } from '../messages';
import FeegaSettings from './FeegaSettings.svelte';
import { settingsHeard } from './settings-state.svelte';

const sent: { kind: ToHost; id?: string }[] = [];

vi.mock('./host', () => ({ toHost: (message: { kind: ToHost }) => sent.push(message) }));

const ROW: ChangeRow = { id: 1, at: '', prop: 'agent', value: 'claude', scope: '', files: ['.feega/swarm.json'], time: 0 };

let mounted: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  sent.length = 0;
  settingsHeard({ kind: ToView.SettingsBackups, snapshots: [], unsafe: false });
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const show = (rows: ChangeRow[]) => {
  mounted = mount(FeegaSettings, { target: document.body, props: { rows } });
  flushSync();
};

const click = (id: string) => {
  (document.querySelector(`[data-testid=${id}]`) as HTMLButtonElement).click();
  flushSync();
};

describe('FeegaSettings', () => {
  it('lists changed settings files apart from the code edits', () => {
    show([ROW]);

    expect(document.querySelector('[data-testid=settings-changed]')?.textContent).toContain('.feega/swarm.json');
  });

  it('shows nothing about changes when none changed', () => {
    show([]);

    expect(document.querySelector('[data-testid=settings-changed]')).toBeNull();
  });

  it('asks the host for the backup state when it appears', () => {
    show([]);

    expect(sent).toContainEqual({ kind: ToHost.SettingsList });
  });

  it('asks again when Restore opens', () => {
    show([]);
    sent.length = 0;

    click('settings-restore-open');

    expect(sent).toContainEqual({ kind: ToHost.SettingsList });
  });

  it('restores the chosen snapshot', () => {
    settingsHeard({ kind: ToView.SettingsBackups, snapshots: [{ id: 'home:1-discard', place: 'home' as never, at: 1, reason: 'discard', files: 3 }], unsafe: false });
    show([]);
    click('settings-restore-open');

    click('settings-restore-go');

    expect(sent).toContainEqual({ kind: ToHost.SettingsRestore, id: 'home:1-discard' });
  });

  it('shows the commit notice once and can dismiss it', () => {
    settingsHeard({ kind: ToView.SettingsBackups, snapshots: [], unsafe: true });
    show([]);

    expect(document.querySelector('[data-testid=settings-notice]')?.textContent).toContain("Commit your Feega settings so they're safe");

    click('settings-notice-dismiss');

    expect(sent).toContainEqual({ kind: ToHost.SettingsNoticeDismiss });
  });
});
