import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { childEditors } from './editors';

class FakeChild extends EventEmitter {
  stdout = Object.assign(new EventEmitter(), { resume: vi.fn() });
  kill = vi.fn();
}

describe('childEditors', () => {
  it('detaches stdout data listener once the editor url is matched', async () => {
    const child = new FakeChild();
    const editors = childEditors('cli.cjs', () => child as unknown as ChildProcess);

    const ensuring = editors.ensure('/tmp/app');
    expect(child.stdout.listenerCount('data')).toBe(1);

    child.stdout.emit('data', Buffer.from('feega: preview of http://localhost:3000 on http://127.0.0.1:4100\nfeega: editor ready on http://127.0.0.1:4101\n'));

    const running = await ensuring;
    expect(running).toEqual({ url: 'http://127.0.0.1:4101', appUrl: 'http://127.0.0.1:4100' });
    expect(child.stdout.listenerCount('data')).toBe(0);
    expect(child.stdout.resume).toHaveBeenCalledTimes(1);

    await editors.release('/tmp/app');
  });
});
