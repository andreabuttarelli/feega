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
