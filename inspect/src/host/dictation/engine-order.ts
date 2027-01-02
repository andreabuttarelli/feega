import type { Transcript } from './whisper';

export enum Engine {
  Blood = 'blood',
  Apple = 'apple',
  Cloud = 'cloud',
  Whisper = 'whisper'
}

export enum FailureKind {
  Permission = 'permission',
  Service = 'service'
}

enum Fallback {
  Next,
  Stop
}

const FALLBACK: Record<FailureKind, Fallback> = {
  [FailureKind.Permission]: Fallback.Stop,
  [FailureKind.Service]: Fallback.Next
};

export class EngineFailure extends Error {
  constructor(readonly kind: FailureKind, message: string) {
    super(message);
  }
}

export type TakeContext = { language?: string };

export type Runners = Record<Engine, (audio: string, context: TakeContext) => Promise<Transcript | null>>;

type Setup = { platform: NodeJS.Platform; cloud: boolean; blood: boolean };

const AVAILABLE: Record<Engine, (setup: Setup) => boolean> = {
  [Engine.Blood]: ({ blood }) => blood,
  [Engine.Apple]: ({ platform }) => platform === 'darwin',
  [Engine.Cloud]: ({ cloud }) => cloud,
  [Engine.Whisper]: () => true
};

const PREFERENCE = [Engine.Blood, Engine.Apple, Engine.Cloud, Engine.Whisper];

export const enginesFor = (setup: Setup): Engine[] => PREFERENCE.filter((engine) => AVAILABLE[engine](setup));

export async function transcribeIn(order: Engine[], runners: Runners, audio: string): Promise<Transcript | null> {
  const context: TakeContext = {};
  let last: unknown = null;
  for (const engine of order) {
    try {
      const heard = await runners[engine](audio, context);
      if (heard) {
        return heard;
      }
    } catch (error) {
      if (error instanceof EngineFailure && FALLBACK[error.kind] === Fallback.Stop) {
        throw error;
      }
      last = error;
    }
  }
  if (last) {
    throw last;
  }

  return null;
}
