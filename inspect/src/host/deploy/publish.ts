import { PublishState, ToView, type ViewMessage } from '../../messages';
import { DEPLOY_PROMPT } from './deploy-prompt';
import { deployScriptOf, runDeploy } from './deploy-script';

const TAIL_LINES = 12;

export async function publish(root: string, post: (message: ViewMessage) => void): Promise<void> {
  const say = (state: PublishState, extra: { url?: string; log?: string[] } = {}) => post({ kind: ToView.Publish, state, prompt: DEPLOY_PROMPT, ...extra });

  if (deployScriptOf(root) === null) {
    say(PublishState.NeedsSetup);
    return;
  }

  say(PublishState.Running);
  const lines: string[] = [];
  const { ok, url } = await runDeploy(root, (line) => lines.push(line));
  if (!ok) {
    say(PublishState.Failed, { log: lines.slice(-TAIL_LINES) });
    return;
  }
  say(PublishState.Done, url ? { url } : {});
}
