import { DictationState, ToView, type ViewMessage } from '../messages';

export const dictation = $state<{ state: DictationState; text: string; level: number; heard: number; language: string }>({ state: DictationState.Unavailable, text: '', level: 0, heard: 0, language: '' });

export function dictationHeard(message: ViewMessage) {
  if (message.kind !== ToView.Dictation) {
    return;
  }
  dictation.state = message.state;
  dictation.language = message.language;
  dictation.level = message.level ?? dictation.level;
  if (message.text !== undefined) {
    dictation.text = message.text;
    dictation.heard += 1;
  }
}
