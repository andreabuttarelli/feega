import { ToView, type CloudState, type ViewMessage } from '../messages';

export const TEAM_PATH = '/app/team';

export const previewLockedOf = (state: CloudState | null): boolean => state?.clientPreview === false;

export enum PreviewAsk {
  Idle = 'idle',
  Asked = 'asked'
}

export enum PreviewState {
  Idle = 'idle',
  Building = 'building',
  Ready = 'ready',
  Failed = 'failed'
}

type PreviewAnswer = Extract<ViewMessage, { kind: ToView.ClientPreview }>;

export type PreviewView = { state: PreviewState.Idle } | { state: PreviewState.Building } | { state: PreviewState.Ready; id: string; url: string; until: string; notices: string[] } | { state: PreviewState.Failed; error: string };

export function previewViewOf(answer: PreviewAnswer | null, ask: PreviewAsk): PreviewView {
  if (!answer) {
    return ask === PreviewAsk.Asked ? { state: PreviewState.Building } : { state: PreviewState.Idle };
  }
  if (answer.error) {
    return { state: PreviewState.Failed, error: answer.error };
  }
  if (!answer.preview) {
    return { state: PreviewState.Idle };
  }

  const { id, url, expiresAt } = answer.preview;
  return { state: PreviewState.Ready, id, url, until: new Date(expiresAt).toLocaleDateString(), notices: answer.notices ?? [] };
}
