export enum Transport {
  P2p = 'p2p',
  Fallback = 'fallback'
}

const SHARE_ACTION: Record<Transport, string> = {
  [Transport.P2p]: 'share_p2p',
  [Transport.Fallback]: 'share_fallback'
};

export const shareActionOf = (transport: Transport): string => SHARE_ACTION[transport];
