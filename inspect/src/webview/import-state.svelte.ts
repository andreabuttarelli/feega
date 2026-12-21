import { ToView, type ViewMessage } from '../messages';
import type { SessionRow } from '../host/import-chat/list';

export const importing = $state<{ rows: SessionRow[] | null; error: string | null; busy: boolean; finished: boolean }>({ rows: null, error: null, busy: false, finished: false });

export function importOpened() {
  Object.assign(importing, { rows: null, error: null, busy: false, finished: false });
}

export function importBusy() {
  Object.assign(importing, { busy: true, error: null });
}

export function importHeard(message: ViewMessage) {
  if (message.kind === ToView.ImportSessions) {
    importing.rows = message.rows;
  } else if (message.kind === ToView.ImportResult) {
    Object.assign(importing, { busy: false, error: message.error, finished: message.error === null });
  }
}
