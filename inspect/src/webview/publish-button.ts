import { PublishState } from '../messages';

export type Publish = { state: PublishState; prompt: string; url?: string; log?: string[] };

export const IDLE_PUBLISH = (prompt = ''): Publish => ({ state: PublishState.Idle, prompt });

export const BUTTON_LABEL: Record<PublishState, string> = {
  [PublishState.Idle]: 'Publish',
  [PublishState.NeedsSetup]: 'Publish',
  [PublishState.Running]: 'Publishing…',
  [PublishState.Done]: 'Publish',
  [PublishState.Failed]: 'Publish'
};

export const fixPrompt = (publish: Publish) => `The Feega Publish button ran .feega/deploy.sh and it failed. Last lines:\n\n${(publish.log ?? []).join('\n')}\n\nFix the script or tell me what I need to do. ${publish.prompt}`;
