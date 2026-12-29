import { describe, expect, it, vi } from 'vitest';

vi.mock('../persisted', () => ({ persisted: () => ({ load: async () => null, save: () => undefined }) }));
vi.mock('../transport/context', () => ({ useTransport: () => null }));
vi.stubGlobal('__DEV__', false);

const { recallVoice, rememberFace, rememberVoices } = await import('./use-team');

describe('a face picked on the phone', () => {
  it('stays on the chat when the chat is opened again', () => {
    rememberVoices([{ id: 'c1', agent: 'Claude Code', title: 'Hero', last: '', updatedAt: 1, running: false, project: 'site', persona: 'Lorenzo' }]);

    rememberFace('c1', { shape: 'hexagon', color: '#ff5100', face: 'happy' });

    expect(recallVoice('c1')).toMatchObject({ persona: 'Lorenzo', face: { shape: 'hexagon' } });
  });
});
