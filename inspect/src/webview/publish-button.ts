import { DeployTarget, type DeployFailure, type TargetFacts } from '../messages';

export type Publish = { targets: TargetFacts[]; running: DeployTarget | null; failed: DeployFailure | null };

export const NO_PUBLISH: Publish = { targets: [], running: null, failed: null };

export enum PublishTrigger {
  Button = 'button',
  Hidden = 'hidden'
}

export enum PublishMark {
  None = 'none',
  Running = 'running',
  Failed = 'failed'
}

export const publishMarkOf = (publish: Publish): PublishMark => {
  if (publish.running) {
    return PublishMark.Running;
  }

  return publish.failed ? PublishMark.Failed : PublishMark.None;
};

export const TAB_LABEL: Record<DeployTarget, string> = {
  [DeployTarget.Staging]: 'Staging',
  [DeployTarget.Production]: 'Production'
};

export const changesLabel = (count: number) => (count === 1 ? '1 change' : `${count} changes`);

export const hostOf = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

export const fixPrompt = (facts: TargetFacts, failure: DeployFailure) => `The Feega Publish panel ran the ${facts.target} deploy script and it failed. Last lines:\n\n${failure.log.join('\n')}\n\nFix the script or tell me what I need to do. ${facts.prompt}`;
