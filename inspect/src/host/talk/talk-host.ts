import { join } from 'node:path';
import { TalkState, ToView, type ViewMessage } from '../../messages';
import { TALKS_DIR, talkMessage } from '../../talk/talk-message';
import type { TalkEvent } from '../../talk/timeline';
import { HelperError, HelperEventKind, type HelperEvent } from '../dictation/dictation-events';
import type { Helper } from '../dictation/dictation';
import type { Streamer } from '../dictation/streamer';
import type { Transcript } from '../dictation/whisper';

export type TalkFiles = {
  ensure: (dir: string) => Promise<unknown>;
  write: (path: string, text: string) => Promise<unknown>;
  remove: (path: string) => Promise<unknown>;
};

export type TalkPort = {
  root: () => string;
  clock: () => Date;
  spawn: (on: (event: HelperEvent) => void, recordTo: string) => Promise<Helper>;
  transcribe: (audio: string) => Promise<Transcript | null>;
  stream: Streamer;
  files: TalkFiles;
  post: (message: ViewMessage) => void;
};

const AUDIO_FILE = 'audio.caf';
const TIMELINE_FILE = 'timeline.json';
const KEEP_NOTHING = '*\n';
const MS = 1000;

const OUTCOME: Record<string, TalkState> = { [HelperError.Denied]: TalkState.Denied };

const idOf = (at: Date) => at.toISOString().slice(0, 19).replace('T', '-').replace(/[:]/g, '');

type Take = {
  id: string;
  dir: string;
  helper: Helper | null;
  unstream: () => void;
  startedAt: number;
  events: TalkEvent[];
  outcome: TalkState;
  cancelled: boolean;
};

export function talkHost(port: TalkPort) {
  let take: Take | null = null;

  const say = (state: TalkState) => port.post({ kind: ToView.Talk, state });

  async function finish(done: Take) {
    take = null;
    if (done.cancelled) {
      await port.files.remove(done.dir);
      say(TalkState.Idle);
      return;
    }
    if (done.outcome !== TalkState.Idle) {
      await port.files.remove(done.dir);
      say(done.outcome);
      return;
    }
    const seconds = Math.round((port.clock().getTime() - done.startedAt) / MS);
    const heard = await port.transcribe(join(done.dir, AUDIO_FILE)).catch(() => null);
    const record = { id: done.id, seconds, events: done.events, transcript: heard?.text ?? '', segments: heard?.segments ?? [] };
    await port.files.write(join(done.dir, TIMELINE_FILE), JSON.stringify(record, null, 2));
    port.post({ kind: ToView.TalkDone, id: done.id, text: talkMessage(record) });
    say(TalkState.Idle);
  }

  function heard(current: Take, event: HelperEvent) {
    if (event.kind === HelperEventKind.Ready) {
      current.startedAt = port.clock().getTime();
      say(TalkState.Recording);
      current.unstream = port.stream(join(current.dir, AUDIO_FILE), (text) => port.post({ kind: ToView.Partial, text }));
    } else if (event.kind === HelperEventKind.Error) {
      current.outcome = OUTCOME[event.code] ?? TalkState.Failed;
    } else if (event.kind === HelperEventKind.Exit) {
      current.unstream();
      void finish(current);
    }
  }

  return {
    async start() {
      if (take) {
        return;
      }
      const id = idOf(port.clock());
      const dir = join(port.root(), TALKS_DIR, id);
      const current: Take = { id, dir, helper: null, unstream: () => undefined, startedAt: port.clock().getTime(), events: [], outcome: TalkState.Idle, cancelled: false };
      take = current;
      say(TalkState.Preparing);
      try {
        await port.files.ensure(dir);
        await port.files.write(join(port.root(), TALKS_DIR, '.gitignore'), KEEP_NOTHING);
        current.helper = await port.spawn((event) => heard(current, event), join(dir, AUDIO_FILE));
      } catch {
        take = null;
        say(TalkState.Failed);
      }
    },

    stop(events: TalkEvent[]) {
      if (!take) {
        return;
      }
      take.events = events;
      take.helper?.stop();
    },

    cancel() {
      if (!take) {
        return;
      }
      take.cancelled = true;
      take.helper?.stop();
    }
  };
}
