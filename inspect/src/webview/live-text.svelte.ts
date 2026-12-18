import { DictationState, ToView, type ViewMessage } from '../messages';
import { NO_LIVE_TEXT, mergeLive, type LiveText } from '../talk/live-text';

export const live = $state<LiveText>({ ...NO_LIVE_TEXT });

export const clearLive = () => Object.assign(live, NO_LIVE_TEXT);

export function liveHeard(message: ViewMessage) {
  if (message.kind === ToView.Partial) {
    Object.assign(live, mergeLive(live, { text: message.text, final: false }));
    return;
  }
  if (message.kind !== ToView.Dictation) {
    return;
  }
  if (message.final && message.text !== undefined) {
    Object.assign(live, mergeLive(live, { text: message.text, final: true }));
    return;
  }
  if (message.state === DictationState.Preparing) {
    clearLive();
  }
}
