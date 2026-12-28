import { describe, expect, it } from 'vitest';
import { ServerState } from '../messages';
import { loadingTextOf, Preview, previewOf, waitLimitRuns } from './preview-load';

describe('what the editor says while the page is not there yet', () => {
  it('says it is adding what the page needs while dependencies install', () => {
    expect(loadingTextOf({ phase: null, server: ServerState.Installing })).toBe('Adding what the page needs…');
  });

  it.each([ServerState.Detecting, ServerState.Starting, ServerState.Running, ServerState.Reloading, ServerState.Restarting, ServerState.Stopped])('says loading the page when the server is %s', (server) => {
    expect(loadingTextOf({ phase: null, server })).toBe('Loading the page…');
  });

  it('keeps the words the host gives for the phase it is in', () => {
    expect(loadingTextOf({ phase: 'Compiling', server: ServerState.Installing })).toBe('Compiling');
  });
});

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

  it.each([ServerState.Installing, ServerState.Starting, ServerState.Restarting])('does not count while the host is %s', (server) => {
    expect(waitLimitRuns({ bridged: false, server })).toBe(false);
  });

  it.each([ServerState.Detecting, ServerState.Running, ServerState.Reloading, ServerState.Stopped])('counts while the server is %s', (server) => {
    expect(waitLimitRuns({ bridged: false, server })).toBe(true);
  });

  it('does not count once the page is connected', () => {
    expect(waitLimitRuns({ bridged: true, server: ServerState.Running })).toBe(false);
  });
});
