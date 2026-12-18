export type PeerChannel = {
  send: (part: Uint8Array) => void;
  buffered: () => number;
  close: () => void;
  onMessage: (listener: (part: Uint8Array) => void) => void;
  onClose: (listener: () => void) => void;
  onDrain: (listener: () => void) => void;
};

export type AcceptedPeer = {
  answer: string;
  channel: Promise<PeerChannel>;
  remoteFingerprint: () => string | null;
  onClose: (listener: () => void) => void;
  close: () => void;
};

export type PeerRuntime = {
  accept: (offer: string, stun: readonly string[]) => Promise<AcceptedPeer>;
};
