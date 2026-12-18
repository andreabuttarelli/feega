export type StreamerPort = {
  partial: (audio: string, offsetMs: number) => Promise<string | null>;
  every: (run: () => void) => () => void;
  clock: () => number;
};

export type Streamer = (audio: string, onText: (text: string) => void) => () => void;

const TAIL_MS = 12_000;

export const streamerOf = (port: StreamerPort): Streamer => (audio, onText) => {
  const began = port.clock();
  let busy = false;
  let over = false;

  async function pass() {
    if (busy || over) {
      return;
    }
    busy = true;
    const offset = Math.max(0, port.clock() - began - TAIL_MS);
    const text = await port.partial(audio, offset).catch(() => null);
    busy = false;
    if (text && !over) {
      onText(text);
    }
  }

  const cancel = port.every(() => void pass());

  return () => {
    over = true;
    cancel();
  };
};
