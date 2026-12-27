import { DictationState, ToView, type ViewMessage } from '../../messages';
import { HelperError, HelperEventKind, type HelperEvent } from './dictation-events';
import { partialsOf } from './partials';
import type { Streamer } from './streamer';
import type { Transcript } from './whisper';

export type Helper = { stop: () => void; wake?: () => void };

export type DictationPort = {
  readiness: () => Promise<DictationState>;
  recordingPath: () => string;
  spawn: (on: (event: HelperEvent) => void, recordTo: string) => Promise<Helper>;
  transcribe: (audio: string) => Promise<Transcript | null>;
  stream: Streamer;
  post: (message: ViewMessage) => void;
};

const OUTCOME: Record<string, DictationState> = {
  [HelperError.Denied]: DictationState.Denied,
  [HelperError.Unavailable]: DictationState.Unavailable
};

export function dictation(port: DictationPort) {
  let helper: Helper | null = null;
  let starting = false;
  let outcome = DictationState.Ready;
  const partials = partialsOf(port.stream, (text) => port.post({ kind: ToView.Partial, text }));

  const say = (state: DictationState, rest: { text?: string; final?: boolean; level?: number } = {}) => port.post({ kind: ToView.Dictation, state, ...rest });

  async function transcribed(audio: string) {
    say(DictationState.Transcribing);
    const heard = await port.transcribe(audio).catch(() => null);
    if (!heard) {
      say(DictationState.Failed);
      return;
    }
    say(DictationState.Ready, { text: heard.text, final: true });
  }

  function heard(event: HelperEvent, audio: string) {
    partials.heard(event, audio);
    if (event.kind === HelperEventKind.Ready) {
      say(DictationState.Listening);
    } else if (event.kind === HelperEventKind.Level) {
      say(DictationState.Listening, { level: event.level });
    } else if (event.kind === HelperEventKind.Error) {
      outcome = OUTCOME[event.code] ?? DictationState.Failed;
    } else if (event.kind === HelperEventKind.Exit) {
      helper = null;
      partials.end();
      const result = outcome;
      outcome = DictationState.Ready;
      if (result !== DictationState.Ready) {
        say(result);
        return;
      }
      void transcribed(audio);
    }
  }

  return {
    async probe() {
      say(await port.readiness());
    },

    async start() {
      if (helper || starting) {
        return;
      }
      starting = true;
      say(DictationState.Preparing);
      const audio = port.recordingPath();
      try {
        helper = await port.spawn((event) => heard(event, audio), audio);
      } catch {
        say(DictationState.Failed);
      }
      starting = false;
    },

    stop() {
      helper?.stop();
    }
  };
}
