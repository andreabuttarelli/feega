import { DictationState, ToView, type ViewMessage } from '../messages';

export const dictation = $state<{ state: DictationState; text: string; level: number; heard: number; notice: string; percent: number | null }>({ state: DictationState.Unavailable, text: '', level: 0, heard: 0, notice: '', percent: null });

export function dictationHeard(message: ViewMessage) {
  if (message.kind !== ToView.Dictation) {
    return;
  }
  dictation.state = message.state;
  dictation.level = message.level ?? dictation.level;
  dictation.notice = message.notice ?? '';
  dictation.percent = message.percent ?? null;
  if (message.text !== undefined) {
    dictation.text = message.text;
    dictation.heard += 1;
  }
}
