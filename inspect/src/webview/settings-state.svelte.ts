import { ToView, type SettingsSnapshot, type ViewMessage } from '../messages';

export const backups = $state<{ snapshots: SettingsSnapshot[]; unsafe: boolean }>({ snapshots: [], unsafe: false });

export function settingsHeard(message: ViewMessage) {
  if (message.kind !== ToView.SettingsBackups) {
    return;
  }
  backups.snapshots = message.snapshots;
  backups.unsafe = message.unsafe;
}
