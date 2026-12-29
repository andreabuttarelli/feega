import { describe, expect, it } from 'vitest';
import { ServerState } from '../messages';
import { Preview, previewOf, waitLimitRuns } from './preview-load';

describe('how long the editor waits before it says the page did not load', () => {
  it('gives up on a page that keeps reloading without ever connecting', () => {
    expect(previewOf({ bridged: false, pageLoaded: true, graceOver: false, stalled: true })).toBe(Preview.PageNotLoaded);
  });

  it('keeps saying the source map is missing for a page that loaded and stayed', () => {
    expect(previewOf({ bridged: false, pageLoaded: true, graceOver: true, stalled: true })).toBe(Preview.NoBridge);
  });

  it('recovers as soon as the page connects', () => {
    expect(previewOf({ bridged: true, pageLoaded: true, graceOver: false, stalled: true })).toBe(Preview.Ready);
  });

  it.each([ServerState.Installing, ServerState.Starting, ServerState.Restarting, ServerState.Stopped])('does not count while the host is %s', (server) => {
    expect(waitLimitRuns({ bridged: false, server })).toBe(false);
  });

  it.each([ServerState.Detecting, ServerState.Running, ServerState.Reloading])('counts while the server is %s', (server) => {
    expect(waitLimitRuns({ bridged: false, server })).toBe(true);
  });

  it('does not count once the page is connected', () => {
    expect(waitLimitRuns({ bridged: true, server: ServerState.Running })).toBe(false);
  });
});
