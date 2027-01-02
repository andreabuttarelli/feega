import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type WebSocket from 'ws';
import { watchSocket } from './socket-watch';

const EVERY_MS = 100;
const OPEN = 1;
const CLOSING = 2;

const fakeSocket = () => Object.assign(new EventEmitter(), { OPEN, readyState: OPEN, ping: vi.fn(), terminate: vi.fn() });

const watched = () => {
  const socket = fakeSocket();
  const silent = vi.fn();
  watchSocket(socket as unknown as WebSocket, EVERY_MS, silent);

  return { socket, silent };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('a watched relay socket', () => {
  it('is ended, not pinged, when it is stuck closing', () => {
    const { socket, silent } = watched();
    socket.emit('open');
    socket.readyState = CLOSING;

    vi.advanceTimersByTime(EVERY_MS);

    expect(socket.ping).not.toHaveBeenCalled();
    expect(socket.terminate).toHaveBeenCalledOnce();
    expect(silent).toHaveBeenCalledOnce();
  });

  it('is left alone once the relay refused it', () => {
    const { socket, silent } = watched();
    socket.emit('unexpected-response');

    vi.advanceTimersByTime(EVERY_MS * 3);

    expect(silent).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
