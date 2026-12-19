import { HelperEventKind, type HelperEvent } from './dictation-events';
import type { Streamer } from './streamer';

export type Partials = ReturnType<typeof partialsOf>;

export function partialsOf(stream: Streamer, show: (text: string) => void) {
  let unstream: () => void = () => undefined;

  return {
    heard(event: HelperEvent, audio: string) {
      if (event.kind === HelperEventKind.Ready && !event.live) {
        unstream = stream(audio, show);
      } else if (event.kind === HelperEventKind.Text && !event.final) {
        show(event.text);
      }
    },

    end() {
      unstream();
      unstream = () => undefined;
    }
  };
}
