import { ToView, type ViewMessage } from '../messages';

export const lease = $state<{ seconds: number | null }>({ seconds: null });

export function leaseHeard(message: ViewMessage) {
  if (message.kind === ToView.StillThere) {
    lease.seconds = message.seconds;
  }
}
