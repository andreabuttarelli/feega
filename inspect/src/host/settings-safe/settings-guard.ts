import type { Watch } from '../file-watch';
import { watchUnder } from '../variants-watch';
import { Reason, settingsBackup } from './settings-backup';
import { SETTINGS_DIR } from './settings-path';

type Deps = { root: string; home: string; watch?: Watch; debounceMs?: number };

const DEBOUNCE_MS = 2000;

export async function settingsGuard({ root, home, watch = watchUnder(SETTINGS_DIR), debounceMs = DEBOUNCE_MS }: Deps) {
  const backup = settingsBackup({ root, home });
  let timer: NodeJS.Timeout | undefined;
  const watching = watch(root, () => {
    clearTimeout(timer);
    timer = setTimeout(() => void backup.snapshot(Reason.Change), debounceMs);
  });

  await backup.snapshot(Reason.Change);

  async function before<T>(reason: Reason, run: () => Promise<T> | T): Promise<T> {
    await backup.snapshot(reason);

    return run();
  }

  return {
    list: backup.list,
    restore: backup.restore,
    before,
    dispose: () => (clearTimeout(timer), watching.dispose())
  };
}

export type SettingsGuard = Awaited<ReturnType<typeof settingsGuard>>;
