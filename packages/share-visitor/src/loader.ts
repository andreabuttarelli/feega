import { Outcome } from '../../share-protocol/src/p2p';
import { UNAVAILABLE, type Link } from './bridge';

export type WorkerPort = {
  post: (message: unknown) => void;
  listen: (listener: (event: { data: unknown; ports: MessagePort[] }) => void) => void;
};

export type LoaderDeps = {
  supported: boolean;
  now: () => number;
  connect: () => Promise<Link>;
  memo: { read: (key: string) => string | null; write: (key: string, value: string) => void };
  worker: () => Promise<WorkerPort>;
  report: (outcome: Outcome) => void;
};

type Question = { kind?: string; path?: string; headers?: Record<string, string> };

export const FAILURE_MEMO_MS = 10 * 60 * 1000;
const FAILURE_KEY = 'feega-p2p-failed';
const LOCAL_PATH = /^\/(?!\/)[^\s\\]*$/;

const failedRecently = (deps: LoaderDeps): boolean => {
  const at = Number(deps.memo.read(FAILURE_KEY));

  return Number.isFinite(at) && at > 0 && deps.now() - at < FAILURE_MEMO_MS;
};

async function answer(link: Link, question: Question, port: MessagePort) {
  if (question.kind !== 'get') {
    return;
  }
  if (typeof question.path !== 'string' || !LOCAL_PATH.test(question.path)) {
    port.postMessage({ error: 'bad path' });
    return;
  }
  try {
    const reply = await link.get(question.path, question.headers ?? {});
    const body = reply.body.buffer.slice(reply.body.byteOffset, reply.body.byteOffset + reply.body.byteLength);
    port.postMessage({ status: reply.status, headers: reply.headers, body });
  } catch (failure) {
    port.postMessage({ error: failure instanceof Error ? failure.message : 'failed' });
  }
}

export async function startBridge(deps: LoaderDeps): Promise<void> {
  if (!deps.supported || failedRecently(deps)) {
    return;
  }
  let link: Link;
  try {
    link = await deps.connect();
  } catch (failure) {
    deps.memo.write(FAILURE_KEY, String(deps.now()));
    if (!(failure instanceof Error && failure.message === UNAVAILABLE)) {
      deps.report(Outcome.Fallback);
    }
    return;
  }
  const worker = await deps.worker();
  worker.listen((event) => event.ports[0] && void answer(link, (event.data ?? {}) as Question, event.ports[0]));
  link.onClose(() => worker.post({ kind: 'gone' }));
  worker.post({ kind: 'ready' });
}
