import type { Present } from '../../../packages/share-protocol/src/frame';
import { ToView, type ViewMessage } from '../../../inspect/src/messages';

export function presenceTo(post: (message: ViewMessage) => void): (visitors: Present[]) => void {
  let shown = false;

  return (visitors) => {
    if (visitors.length === 0 && !shown) {
      return;
    }

    shown = visitors.length > 0;
    post({ kind: ToView.Peers, peers: visitors });
  };
}

export function peerCounter(report: (count: number) => void) {
  let direct = 0;
  let phone = 0;
  let share = 0;
  let last = -1;

  const emit = () => {
    const total = direct + phone + share;
    if (total === last) {
      return;
    }
    last = total;
    report(total);
  };

  return {
    direct: (count: number) => {
      direct = Math.max(0, count);
      emit();
    },
    phone: (visitors: Present[]) => {
      phone = visitors.length;
      emit();
    },
    share: (visitors: Present[]) => {
      share = visitors.length;
      emit();
    }
  };
}
