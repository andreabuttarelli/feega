import { describe, expect, it } from 'vitest';
import { LOCKDOWN_SOURCE, LOCKED_GLOBALS, lockdown } from './lockdown';

describe('lockdown', () => {
  it('removes every way out of the sandbox', () => {
    const scope: Record<string, unknown> = Object.fromEntries(LOCKED_GLOBALS.map((name) => [name, () => 'open']));
    scope.keep = 1;
    lockdown(scope);
    for (const name of LOCKED_GLOBALS) {
      expect(scope[name], name).toBeUndefined();
    }
    expect(scope.keep).toBe(1);
  });

  it('cannot be undone by the plugin', () => {
    const scope: Record<string, unknown> = { fetch: () => 'open' };
    lockdown(scope);
    expect(() => {
      'use strict';
      scope.fetch = () => 'open';
    }).toThrow();
  });

  it('closes the network, storage, nested workers and script loading', () => {
    expect(LOCKED_GLOBALS).toEqual(expect.arrayContaining(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'Worker', 'SharedWorker', 'BroadcastChannel', 'WebTransport']));
  });

  describe('inside the worker', () => {
    function worker() {
      const posted: unknown[] = [];
      const listeners: Record<string, ((event: unknown) => void)[]> = {};
      const printed: string[] = [];
      const scope = {
        fetch: () => 'open',
        console: { log: (...a: unknown[]) => printed.push(a.join(' ')), info: () => undefined, warn: () => undefined, error: () => undefined },
        postMessage: (message: unknown) => posted.push(message),
        addEventListener: (type: string, handle: (event: unknown) => void) => (listeners[type] ??= []).push(handle)
      };
      new Function('self', LOCKDOWN_SOURCE)(scope);
      const emit = (type: string, event: unknown) => listeners[type]?.forEach((handle) => handle(event));
      return { scope, posted, emit, printed };
    }

    it('reports what the plugin prints, and still prints it', () => {
      const { scope, posted, printed } = worker();
      scope.console.warn('radius', 4, new Error('too big'));
      scope.console.log('hello');
      expect(posted).toEqual([
        { type: 'log', level: 'warn', text: 'radius 4 too big' },
        { type: 'log', level: 'log', text: 'hello' }
      ]);
      expect(printed).toEqual(['hello']);
    });

    it('reports an uncaught error and an unhandled rejection', () => {
      const { posted, emit } = worker();
      emit('error', { message: 'x is not defined' });
      emit('unhandledrejection', { reason: new Error('nope') });
      expect(posted).toEqual([
        { type: 'error', text: 'x is not defined' },
        { type: 'error', text: 'nope' }
      ]);
    });

    it('answers a ping, so the editor can tell a plugin that hangs', () => {
      const { posted, emit } = worker();
      emit('message', { data: { type: 'ping' } });
      emit('message', { data: { type: 'signal' } });
      expect(posted).toEqual([{ type: 'pong' }]);
    });

    it('still closes the network', () => {
      expect(worker().scope.fetch).toBeUndefined();
    });
  });
});
