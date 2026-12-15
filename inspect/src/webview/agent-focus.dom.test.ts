import { flushSync } from 'svelte';
import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import { trackInEffect } from './agent-focus-effect.svelte';
import { focus, track } from './agent-focus.svelte';

const chat = (running: boolean): ChatRow => ({ id: '1', agent: 'claude' as never, slug: 'a', title: 't', updatedAt: 1, running });

describe('agent focus', () => {
  it('counts a finished run once without retriggering the effect that tracks chats', () => {
    track([chat(true)]);

    const watching = trackInEffect([chat(false)]);
    flushSync();
    watching.stop();

    expect(focus.unread).toEqual({ a: 1 });
    expect(watching.runs()).toBe(1);
  });
});
