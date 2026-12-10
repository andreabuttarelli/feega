import { describe, expect, it } from 'vitest';
import { CloudSignIn, ToView } from '../messages';
import { PreviewAsk, PreviewState, TEAM_PATH, previewLockedOf, previewViewOf } from './client-preview-view';

const state = (clientPreview?: boolean) => ({ signIn: CloudSignIn.SignedIn, ready: true, clientPreview });

describe('previewLockedOf', () => {
  it('locks the client link when the plan refuses it', () => {
    expect(previewLockedOf(state(false))).toBe(true);
  });

  it('leaves it open when the plan allows it or is not known yet', () => {
    expect(previewLockedOf(state(true))).toBe(false);
    expect(previewLockedOf(state())).toBe(false);
    expect(previewLockedOf(null)).toBe(false);
  });

  it('sends the locked section to the team page', () => {
    expect(TEAM_PATH).toBe('/app/team');
  });
});

describe('previewViewOf', () => {
  it('carries what the static build cannot run next to the link', () => {
    const answer = { kind: ToView.ClientPreview as const, preview: { id: 'a', url: 'u', expiresAt: 0 }, notices: ['no server load'] };

    expect(previewViewOf(answer, PreviewAsk.Idle)).toMatchObject({ state: PreviewState.Ready, notices: ['no server load'] });
  });

  it('has no notices when the build said none', () => {
    const answer = { kind: ToView.ClientPreview as const, preview: { id: 'a', url: 'u', expiresAt: 0 } };

    expect(previewViewOf(answer, PreviewAsk.Idle)).toMatchObject({ notices: [] });
  });
});
