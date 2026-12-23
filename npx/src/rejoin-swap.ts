import type { Rejoined } from '../../inspect/src/host/rejoin-route';

type Outcome = { live: true } | { live: false; reason: string };

type Swapping = { attach: (share: Rejoined) => boolean; reshare: () => Promise<Outcome> };

export const rejoinSwap = ({ attach, reshare }: Swapping) => async (share: Rejoined): Promise<boolean> => {
  if (!attach(share)) {
    return false;
  }

  return (await reshare()).live;
};
