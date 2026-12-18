import type { CanvasShotAsk, CanvasShotReply } from '../agents/canvas-shot';
import type { ReplayReport } from '../host/flow-record';
import { AgentAsk, ToHost, type AgentFileAsk, type ChangeRow, type HostMessage } from '../messages';

type Ask = { id: number; ask: AgentAsk; selection: boolean; file?: AgentFileAsk; selectors?: string[]; canvas?: CanvasShotAsk; flow?: string };

export type FileReply = { text: string | null; error: string | null };

type AskDeps = { capture: (selection: boolean) => Promise<string | null>; context: () => string | null; changes: () => ChangeRow[]; file: (ask: AgentAsk.Read | AgentAsk.Write, file: AgentFileAsk) => Promise<FileReply>; sources: (selectors: string[]) => Promise<Record<string, string>>; canvasShot: (ask: CanvasShotAsk) => Promise<CanvasShotReply>; replayFlow: (slug: string) => Promise<ReplayReport> };

type Answer = Extract<HostMessage, { kind: ToHost.AgentAnswer }>;

const NO_FILE = 'The question names no file.';

const NO_CANVAS = 'The question names no canvas.';

const NO_FLOW = 'The question names no flow.';

const rowsText = (rows: ChangeRow[]) => (rows.length ? JSON.stringify(rows) : null);

export async function answerAsk({ id, ask, selection, file, selectors = [], canvas, flow }: Ask, deps: AskDeps): Promise<Answer> {
  const answer = (png: string | null, text: string | null, error?: string): Answer => (error ? { kind: ToHost.AgentAnswer, id, png, text, error } : { kind: ToHost.AgentAnswer, id, png, text });
  const filed = async (op: AgentAsk.Read | AgentAsk.Write): Promise<Answer> => {
    if (!file) {
      return answer(null, null, NO_FILE);
    }
    const reply = await deps.file(op, file);

    return answer(null, reply.text, reply.error ?? undefined);
  };
  const answers: Record<AgentAsk, () => Promise<Answer> | Answer> = {
    [AgentAsk.Screenshot]: async () => answer(await deps.capture(selection), null),
    [AgentAsk.Context]: () => answer(null, deps.context()),
    [AgentAsk.Changes]: () => answer(null, rowsText(deps.changes())),
    [AgentAsk.Read]: () => filed(AgentAsk.Read),
    [AgentAsk.Write]: () => filed(AgentAsk.Write),
    [AgentAsk.CanvasShot]: async () => {
      if (!canvas) {
        return answer(null, null, NO_CANVAS);
      }
      const shot = await deps.canvasShot(canvas);

      return answer(shot.png, shot.note);
    },
    [AgentAsk.ReplayFlow]: async () => (flow ? answer(null, JSON.stringify(await deps.replayFlow(flow))) : answer(null, null, NO_FLOW)),
    [AgentAsk.Sources]: async () => answer(null, JSON.stringify(await deps.sources(selectors)))
  };

  return answers[ask]();
}

export function fileAsker(post: (message: HostMessage) => unknown) {
  const waiting = new Map<number, (reply: FileReply) => void>();
  let next = 0;

  return {
    ask: (ask: AgentAsk.Read | AgentAsk.Write, file: AgentFileAsk): Promise<FileReply> =>
      new Promise((resolve) => {
        const id = ++next;
        waiting.set(id, resolve);
        post({ kind: ToHost.AgentFile, id, ask, file });
      }),
    answer: ({ id, text, error }: FileReply & { id: number }) => {
      waiting.get(id)?.({ text, error });
      waiting.delete(id);
    }
  };
}
