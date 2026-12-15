import type { DeployTarget, TargetFacts } from '../../messages';
import { commitsSince } from './deploy-git';
import { lastDeploy } from './deploy-history';
import { deployPrompt } from './deploy-prompt';
import { deployScriptOf } from './deploy-script';

export async function factsOf(root: string, target: DeployTarget): Promise<TargetFacts> {
  const last = lastDeploy(root, target);

  return {
    target,
    ready: deployScriptOf(root, target) !== null,
    prompt: deployPrompt(target),
    url: last?.url ?? null,
    at: last?.at ?? null,
    by: last?.by ?? null,
    changes: await commitsSince(root, last?.commit ?? null)
  };
}
