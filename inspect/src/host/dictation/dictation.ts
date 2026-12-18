import { DictationState, ToView, type ViewMessage } from '../../messages';
import { HelperError, HelperEventKind, type HelperEvent } from './dictation-events';

export type Helper = { stop: () => void };

export type DictationPort = {
  supported: () => Promise<boolean>;
  language: () => string;
  spawn: (locale: string, on: (event: HelperEvent) => void) => Promise<Helper>;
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
  let state = DictationState.Ready;

  const say = (next: DictationState, rest: { text?: string; final?: boolean; level?: number } = {}) => (state = next, port.post({ kind: ToView.Dictation, state: next, ...rest, language: port.language() }));

  function heard(event: HelperEvent) {
    if (event.kind === HelperEventKind.Ready) {
      say(DictationState.Listening);
    } else if (event.kind === HelperEventKind.Level) {
      say(DictationState.Listening, { level: event.level });
    } else if (event.kind === HelperEventKind.Text) {
      say(DictationState.Listening, { text: event.text, final: event.final });
    } else if (event.kind === HelperEventKind.Error) {
      outcome = OUTCOME[event.code] ?? DictationState.Failed;
    } else if (event.kind === HelperEventKind.Exit) {
      helper = null;
      say(outcome);
      outcome = DictationState.Ready;
    }
  }

  return {
    async probe() {
      say((await port.supported()) ? DictationState.Ready : DictationState.Unavailable);
    },

    async start() {
      if (helper || starting) {
        return;
      }
      starting = true;
      say(DictationState.Preparing);
      try {
        helper = await port.spawn(port.language(), heard);
      } catch {
        say(DictationState.Failed);
      }
      starting = false;
    },

    announce() {
      say(state);
    },

    stop() {
      helper?.stop();
    }
  };
}
