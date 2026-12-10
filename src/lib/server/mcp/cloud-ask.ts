import { answeredOf, type Answered, type AskArgs, type AskKind } from '../../../../packages/share-protocol/src/ask';
import { ToolRefusal, type Asker } from './ports';

export type RoomRef = { repo: string; ref: string };

export type Line = {
  ask: (message: { id: string; ask: AskKind; args?: AskArgs }) => void;
  onAnswer: (handler: (payload: Record<string, unknown>) => void) => void;
  leave: () => void;
};

export type CloudAskDeps = { join: (room: RoomRef) => Promise<Line>; newId: () => string; timeoutMs: number };

const NO_REPO = 'This project has no GitHub repo, so there is no browser editor to ask.';
const NO_ANSWER = 'The browser editor did not answer in time. Reload the project tab and ask again.';

export function cloudAsker({ join, newId, timeoutMs }: CloudAskDeps): Asker {
  return async ({ project, kind, args }) => {
    if (!project.repo) {
      throw new ToolRefusal(NO_REPO);
    }

    const id = newId();
    const line = await join({ repo: project.repo, ref: project.branch ?? '' });

    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      return await new Promise<Answered>((resolve, reject) => {
        timer = setTimeout(() => reject(new ToolRefusal(NO_ANSWER)), timeoutMs);
        line.onAnswer((payload) => payload.id === id && resolve(answeredOf(payload)));
        line.ask({ id, ask: kind, ...(args && { args }) });
      });
    } finally {
      clearTimeout(timer);
      line.leave();
    }
  };
}
