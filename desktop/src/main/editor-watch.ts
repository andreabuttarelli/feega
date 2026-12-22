import type { WebContents } from 'electron';
import { Retry, retries } from './retries';

export type Log = (event: string, data: unknown) => void;

export type EditorWatch = {
  contents: WebContents;
  reload: () => void;
  gaveUp: (reason: string) => void;
  reloadWanted: (signal: AbortSignal) => Promise<boolean>;
  log: Log;
};

const LEFT_ON_PURPOSE = 'clean-exit';

export function watchEditor({ contents, reload, gaveUp, reloadWanted, log }: EditorWatch) {
  const retry = retries();
  let asking: AbortController | null = null;

  const answered = () => {
    asking?.abort();
    asking = null;
  };

  contents.on('render-process-gone', (_event, { reason, exitCode }) => {
    log('editor-gone', { reason, exitCode });
    answered();
    if (reason === LEFT_ON_PURPOSE) {
      return;
    }
    if (retry() === Retry.GiveUp) {
      gaveUp(reason);
      return;
    }
    reload();
  });

  const offer = () => {
    if (asking) {
      return;
    }
    const question = new AbortController();
    asking = question;
    void reloadWanted(question.signal).then((yes) => {
      if (question.signal.aborted) {
        return;
      }
      asking = null;
      if (yes) {
        contents.forcefullyCrashRenderer();
      }
    });
  };

  contents.on('unresponsive', () => {
    log('editor-stuck', {});
    offer();
  });

  contents.on('responsive', () => {
    log('editor-answers', {});
    answered();
  });

  return offer;
}
