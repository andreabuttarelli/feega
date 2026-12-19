import { TalkState, ToView, type ViewMessage } from '../messages';
import { timelineRecorder, type Noted } from '../talk/timeline';

export const talk = $state<{ state: TalkState; detail?: string }>({ state: TalkState.Idle });

const recorder = timelineRecorder(() => Date.now());

export function talkHeard(message: ViewMessage) {
  if (message.kind !== ToView.Talk) {
    return;
  }
  talk.state = message.state;
  talk.detail = message.detail;
  if (message.state === TalkState.Recording) {
    recorder.start();
  }
}

export function dismissTalk() {
  talk.state = TalkState.Idle;
  talk.detail = undefined;
}

export const noteTalk = (event: Noted) => recorder.note(event);

export const endTalk = () => recorder.stop();
