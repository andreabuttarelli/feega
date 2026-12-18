import { createRequire } from 'node:module';
import { join } from 'node:path';
import { CHANNEL_LABEL, HIGH_WATER_BYTES } from '../../../../../packages/share-protocol/src/p2p';
import { CandidatePolicy, withCandidates } from './candidates';
import type { AcceptedPeer, PeerChannel, PeerRuntime } from './runtime';

type Message = string | Buffer | ArrayBuffer;

type DcChannel = {
  getLabel: () => string;
  isOpen: () => boolean;
  close: () => void;
  sendMessageBinary: (bytes: Uint8Array) => boolean;
  bufferedAmount: () => number;
  setBufferedAmountLowThreshold: (size: number) => void;
  onOpen: (listener: () => void) => void;
  onClosed: (listener: () => void) => void;
  onError: (listener: (error: string) => void) => void;
  onMessage: (listener: (message: Message) => void) => void;
  onBufferedAmountLow: (listener: () => void) => void;
};

type DcConnection = {
  close: () => void;
  setRemoteDescription: (sdp: string, type: 'Offer') => void;
  localDescription: () => { sdp: string } | null;
  remoteFingerprint: () => { value: string };
  onGatheringStateChange: (listener: (state: string) => void) => void;
  onStateChange: (listener: (state: string) => void) => void;
  onDataChannel: (listener: (channel: DcChannel) => void) => void;
};

export type DcLib = { PeerConnection: new (name: string, config: { iceServers: string[] }) => DcConnection };

type Importer = (name: string) => Promise<unknown>;

const MODULE = 'node-datachannel';
const OFF = '0';
const GATHER_MS = 3000;
const LOST_STATES = new Set(['failed', 'closed']);

const here = () => (typeof __dirname === 'string' ? __dirname : process.cwd());

const nodeImport: Importer = async (name) => createRequire(join(here(), 'feega-p2p.cjs'))(name);

const bytesOf = (message: Message): Uint8Array | null => {
  if (typeof message === 'string') {
    return null;
  }

  return message instanceof ArrayBuffer ? new Uint8Array(message) : new Uint8Array(message.buffer, message.byteOffset, message.byteLength);
};

function channelOf(raw: DcChannel): PeerChannel {
  raw.setBufferedAmountLowThreshold(HIGH_WATER_BYTES / 2);

  return {
    send: (part) => void raw.sendMessageBinary(part),
    buffered: () => raw.bufferedAmount(),
    close: () => raw.close(),
    onMessage: (listener) => raw.onMessage((message) => {
      const bytes = bytesOf(message);
      bytes && listener(bytes);
    }),
    onClose: (listener) => raw.onClosed(listener),
    onDrain: (listener) => raw.onBufferedAmountLow(listener)
  };
}

function answerOf(connection: DcConnection, offer: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const finish = () => {
      const described = connection.localDescription();
      described ? resolve(described.sdp) : reject(new Error('no answer'));
    };
    const timer = setTimeout(finish, GATHER_MS);
    connection.onGatheringStateChange((state) => state === 'complete' && (clearTimeout(timer), finish()));
    connection.setRemoteDescription(offer, 'Offer');
  });
}

function runtimeOf(lib: DcLib, policy: CandidatePolicy): PeerRuntime {
  return {
    accept: async (offer, stun) => {
      const connection = new lib.PeerConnection('feega-host', { iceServers: [...stun] });
      const lost: (() => void)[] = [];
      connection.onStateChange((state) => LOST_STATES.has(state) && lost.forEach((listener) => listener()));
      const channel = new Promise<PeerChannel>((resolve, reject) => {
        connection.onDataChannel((raw) => {
          if (raw.getLabel() !== CHANNEL_LABEL) {
            raw.close();
            return;
          }
          raw.onError((error) => reject(new Error(error)));
          raw.isOpen() ? resolve(channelOf(raw)) : raw.onOpen(() => resolve(channelOf(raw)));
        });
      });
      channel.catch(() => undefined);
      try {
        const answer = withCandidates(await answerOf(connection, offer), policy);

        return { answer, channel, remoteFingerprint: () => connection.remoteFingerprint().value.toLowerCase(), onClose: (listener) => void lost.push(listener), close: () => connection.close() } satisfies AcceptedPeer;
      } catch (failure) {
        connection.close();
        throw failure;
      }
    }
  };
}

export async function loadRuntime(policy: CandidatePolicy, env: NodeJS.ProcessEnv, importer: Importer = nodeImport): Promise<PeerRuntime | null> {
  if (env.FEEGA_SHARE_P2P === OFF) {
    return null;
  }
  try {
    const loaded = (await importer(MODULE)) as DcLib & { default?: DcLib };

    return runtimeOf(loaded.default ?? loaded, policy);
  } catch {
    return null;
  }
}
