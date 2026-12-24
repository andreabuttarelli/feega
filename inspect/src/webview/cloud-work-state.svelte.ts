import { ToHost, ToView, type ViewMessage } from '../messages';
import { CloudAct, type CloudWork } from '../cloud-work';
import { savedOf, type CloudSaved } from './cloud-save';
import { toHost } from './host';

export const POLL_MS = 30_000;
export const ANSWER_LIMIT_MS = 180_000;

export const cloudWork = $state<{ work: CloudWork | null; pending: CloudAct | null; said: CloudSaved | null }>({ work: null, pending: null, said: null });

let waiting: ReturnType<typeof setTimeout> | undefined;

function settle(act: CloudAct, work: CloudWork | null) {
  clearTimeout(waiting);
  cloudWork.pending = null;
  cloudWork.said = savedOf(act, work?.done ?? null);
}

export function askCloud(act: CloudAct) {
  if (act !== CloudAct.Status) {
    cloudWork.pending = act;
    cloudWork.said = null;
    clearTimeout(waiting);
    waiting = setTimeout(() => settle(act, null), ANSWER_LIMIT_MS);
  }

  toHost({ kind: ToHost.CloudWork, act });
}

export function cloudWorkHeard(message: ViewMessage) {
  if (message.kind !== ToView.CloudWork) {
    return;
  }

  cloudWork.work = message.work ?? cloudWork.work;
  if (message.act === cloudWork.pending) {
    settle(message.act, message.work);
  }
}

export function watchCloud(): () => void {
  const look = () => document.hidden || askCloud(CloudAct.Status);
  look();
  const timer = setInterval(look, POLL_MS);
  document.addEventListener('visibilitychange', look);

  return () => (clearInterval(timer), document.removeEventListener('visibilitychange', look));
}
