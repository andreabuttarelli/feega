import { describe, expect, it } from 'vitest';
import { FrameDecision, frameAfterFailure, frameDecision } from './frame-nav';

const EDITOR = 'http://127.0.0.1:4100/';
const ORIGINS = { app: new URL('http://127.0.0.1:5173/'), preview: 'http://127.0.0.1:5180' };

describe('frameDecision', () => {
  it('keeps the editor and the preview iframe where they are', () => {
    expect(frameDecision(`${EDITOR}project`, EDITOR, ORIGINS, true)).toBe(FrameDecision.Allow);
    expect(frameDecision('http://127.0.0.1:5180/login', EDITOR, ORIGINS, false)).toBe(FrameDecision.Allow);
    expect(frameDecision('http://127.0.0.1:5173/login?/github', EDITOR, ORIGINS, false)).toBe(FrameDecision.Allow);
  });

  it('does not let the editor document navigate to the app', () => {
    expect(frameDecision('http://127.0.0.1:5173/login?/github', EDITOR, ORIGINS, true)).toBe(FrameDecision.Stay);
    expect(frameDecision('http://127.0.0.1:5180/login?/github', EDITOR, ORIGINS, true)).toBe(FrameDecision.Stay);
  });

  it('leaves a provider navigation to the preview page', () => {
    expect(frameDecision('https://github.com/login/oauth/authorize?redirect_to=http://127.0.0.1:5173/auth/callback', EDITOR, ORIGINS, false)).toBe(FrameDecision.Allow);
    expect(frameDecision('https://github.com/login/oauth/authorize', EDITOR, ORIGINS, true)).toBe(FrameDecision.Stay);
  });

  it('holds a mail, phone or custom scheme a page opens, unless it is played', () => {
    expect(frameDecision('mailto:a@b.c', EDITOR, ORIGINS, false, false)).toBe(FrameDecision.Stay);
    expect(frameDecision('feega-effect-test://x', EDITOR, ORIGINS, false, false)).toBe(FrameDecision.Stay);
    expect(frameDecision('mailto:a@b.c', EDITOR, ORIGINS, false, true)).toBe(FrameDecision.Allow);
  });

  it('sends a refused loopback frame back to the preview', () => {
    expect(frameAfterFailure(ORIGINS.preview, 'http://127.0.0.1:50982/login?/github')).toBe('http://127.0.0.1:5180/login?/github');
    expect(frameAfterFailure(ORIGINS.preview, 'http://127.0.0.1:5180/login')).toBeNull();
    expect(frameAfterFailure(ORIGINS.preview, 'https://github.com/login')).toBeNull();
  });
});
