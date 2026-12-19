import { join } from 'node:path';
import { TalkState, ToView, type ViewMessage } from '../../messages';
import { TALKS_DIR, talkMessage } from '../../talk/talk-message';
import type { TalkEvent } from '../../talk/timeline';
import { HelperError, HelperEventKind, type HelperEvent } from '../dictation/dictation-events';
import { EngineFailure, FailureKind } from '../dictation/engine-order';
import type { Helper } from '../dictation/dictation';
import { partialsOf, type Partials } from '../dictation/partials';
import type { Streamer } from '../dictation/streamer';
import type { Transcript } from '../dictation/whisper';

export type TalkFiles = {
  ensure: (dir: string) => Promise<unknown>;
  write: (path: string, text: string) => Promise<unknown>;
  remove: (path: string) => Promise<unknown>;
};

export type TalkPort = {
  root: () => string;
  audioFile: string;
  clock: () => Date;
  spawn: (on: (event: HelperEvent) => void, recordTo: string) => Promise<Helper>;
  transcribe: (audio: string) => Promise<Transcript | null>;
  stream: Streamer;
  files: TalkFiles;
  post: (message: ViewMessage) => void;
};

const TIMELINE_FILE = 'timeline.json';
const KEEP_NOTHING = '*\n';
const MS = 1000;

const OUTCOME: Record<string, TalkState> = { [HelperError.Denied]: TalkState.Denied };

const READ_FAILURE: Record<FailureKind, TalkState> = { [FailureKind.Permission]: TalkState.Denied, [FailureKind.Service]: TalkState.Unheard };

const MAX_DETAIL = 200;

const lastLineOf = (error: unknown) => String(error instanceof Error ? error.message : error).trim().split('\n').at(-1)!.slice(0, MAX_DETAIL);

const idOf = (at: Date) => at.toISOString().slice(0, 19).replace('T', '-').replace(/[:]/g, '');

type Take = {
  id: string;
  dir: string;
  helper: Helper | null;
  partials: Partials;
  startedAt: number;
  events: TalkEvent[];
  outcome: TalkState;
  cancelled: boolean;
};

export function talkHost(port: TalkPort) {
  let take: Take | null = null;

  const say = (state: TalkState, detail?: string) => port.post({ kind: ToView.Talk, state, ...(detail ? { detail } : {}) });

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
    const outcome = await port.transcribe(join(done.dir, port.audioFile)).then((found) => ({ found }), (error: unknown) => ({ error }));
    if ('error' in outcome) {
      const kind = outcome.error instanceof EngineFailure ? outcome.error.kind : FailureKind.Service;
      say(READ_FAILURE[kind], kind === FailureKind.Permission ? undefined : lastLineOf(outcome.error));
      return;
    }
    const heard = outcome.found;
    if (heard === null) {
      say(TalkState.NotReady);
      return;
    }
    const record = { id: done.id, seconds, events: done.events, transcript: heard.text, segments: heard.segments };
    await port.files.write(join(done.dir, TIMELINE_FILE), JSON.stringify(record, null, 2));
    port.post({ kind: ToView.TalkDone, id: done.id, text: talkMessage(record) });
    say(TalkState.Idle);
  }

  function heard(current: Take, event: HelperEvent) {
    current.partials.heard(event, join(current.dir, port.audioFile));
    if (event.kind === HelperEventKind.Ready) {
      current.startedAt = port.clock().getTime();
      say(TalkState.Recording);
    } else if (event.kind === HelperEventKind.Error) {
      current.outcome = OUTCOME[event.code] ?? TalkState.Failed;
    } else if (event.kind === HelperEventKind.Exit) {
      current.partials.end();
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
      const current: Take = { id, dir, helper: null, partials: partialsOf(port.stream, (text) => port.post({ kind: ToView.Partial, text })), startedAt: port.clock().getTime(), events: [], outcome: TalkState.Idle, cancelled: false };
      take = current;
      say(TalkState.Preparing);
      try {
        await port.files.ensure(dir);
        await port.files.write(join(port.root(), TALKS_DIR, '.gitignore'), KEEP_NOTHING);
        current.helper = await port.spawn((event) => heard(current, event), join(dir, port.audioFile));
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
