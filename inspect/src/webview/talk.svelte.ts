import { TalkState, ToView, type ViewMessage } from '../messages';
import { timelineRecorder, type Noted } from '../talk/timeline';

export const talk = $state<{ state: TalkState }>({ state: TalkState.Idle });

const recorder = timelineRecorder(() => Date.now());

export function talkHeard(message: ViewMessage) {
  if (message.kind !== ToView.Talk) {
    return;
  }
  talk.state = message.state;
  if (message.state === TalkState.Recording) {
    recorder.start();
  }
}

export const noteTalk = (event: Noted) => recorder.note(event);

export const endTalk = () => recorder.stop();
