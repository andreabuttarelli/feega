import type { CloudComment } from '../host/cloud-api';
import { fromChanges, fromComments, type HandoffChange } from '../host/session-prompt';
import type { ChangeRow } from '../messages';
import { threadsOf } from './comments';

export function handoffLines(changes: ChangeRow[], comments: CloudComment[], page: string): HandoffChange[] {
  const notes = threadsOf(comments.filter((c) => !c.guest), false).map((thread) => ({
    file: thread.root.sourceFile,
    line: thread.root.sourceLine,
    col: thread.root.sourceCol,
    body: thread.root.body,
    selector: thread.root.selector,
    page,
    time: Date.parse(thread.root.createdAt) || 0
  }));

  return [...fromChanges(changes), ...fromComments(notes)];
}
