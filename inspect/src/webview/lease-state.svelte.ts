import { ToView, type ViewMessage } from '../messages';
import type { StopBecause } from '../lease/host';

export const lease = $state<{ seconds: number | null; because: StopBecause }>({ seconds: null, because: 'idle' });

export function leaseHeard(message: ViewMessage) {
  if (message.kind === ToView.StillThere) {
    lease.seconds = message.seconds;
    lease.because = message.because ?? 'idle';
  }
}
