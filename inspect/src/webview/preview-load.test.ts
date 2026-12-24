import { describe, expect, it } from 'vitest';
import { ServerState } from '../messages';
import { loadingTextOf } from './preview-load';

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
