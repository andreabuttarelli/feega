import { DeployTarget, ToView, type DeployFailure, type ViewMessage } from '../../messages';
import { factsOf } from './deploy-facts';
import { authorOf, headOf } from './deploy-git';
import { recordDeploy } from './deploy-history';
import { runDeploy } from './deploy-script';

const TAIL_LINES = 12;

type Post = (message: ViewMessage) => void;

export async function publishInfo(root: string, post: Post, running: DeployTarget | null = null, failed: DeployFailure | null = null): Promise<void> {
  const targets = await Promise.all(Object.values(DeployTarget).map((target) => factsOf(root, target)));
  post({ kind: ToView.Publish, targets, running, failed });
}

export async function publish(root: string, target: DeployTarget, post: Post, now = Date.now): Promise<void> {
  await publishInfo(root, post, target);
  const commit = await headOf(root);
  const { ok, url, log } = await runDeploy(root, target);
  if (!ok) {
    await publishInfo(root, post, null, { target, log: log.slice(-TAIL_LINES) });
    return;
  }
  recordDeploy(root, target, { url, at: now(), by: await authorOf(root), commit });
  await publishInfo(root, post);
}
