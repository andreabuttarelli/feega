import { describe, expect, it } from 'vitest';
import { alertOf, MAX_FACE_CHARS, pngFace, type Subject } from './agent-alert';
import { AgentEventKind, type AgentEvent } from './agent-session';

const ada: Subject = { agent: 'Ada', title: 'Fix the menu', project: 'shop', chat: 'c1' };

const done = (reason: string): AgentEvent => ({ kind: AgentEventKind.Done, reason });
const read = (event: AgentEvent, subject: Subject = ada) => alertOf(event, () => subject);

describe('what a notification says', () => {
  it('names the agent and what happened, then the chat and the project', () => {
    expect(read(done('end_turn'))).toEqual({ kind: 'finished', chat: 'c1', agent: 'Ada', title: 'Ada finished', text: 'Fix the menu · shop' });
  });

  it('keeps each way of stopping clear', () => {
    expect(['refusal', 'max_tokens', 'max_turn_requests'].map((reason) => read(done(reason))?.title)).toEqual(['Ada was refused', 'Ada ran out of room', 'Ada hit its turn limit']);
    expect(read({ kind: AgentEventKind.Failed, reason: 'boom' })?.title).toBe('Ada stopped with an error');
  });

  it('says how to go on after a usage limit', () => {
    expect(read({ kind: AgentEventKind.Failed, reason: '429 rate limit exceeded' })).toEqual({ kind: 'finished', chat: 'c1', agent: 'Ada', title: 'Ada hit its usage limit', text: 'Fix the menu · shop. Switch provider to continue.' });
  });

  it('says what the permission is for', () => {
    const event = { kind: AgentEventKind.Permission, id: 'p', tool: { kind: 'execute' }, options: [] } as unknown as AgentEvent;

    expect(read(event)?.title).toBe('Ada needs permission to run a command');
  });

  it('does not repeat a chat that has no name of its own', () => {
    expect(read(done('end_turn'), { ...ada, title: 'Ada' })?.text).toBe('shop');
    expect(read(done('end_turn'), { ...ada, title: '' })?.text).toBe('shop');
  });

  it('asks who the agent is only when there is something to say', () => {
    const asked = () => {
      throw new Error('asked');
    };

    expect(alertOf({ kind: AgentEventKind.Text, text: 'hi' } as AgentEvent, asked)).toBeNull();
    expect(alertOf(done('cancelled'), () => ada)).toBeNull();
  });
});

describe('a face that crosses from the page', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';

  it('is a small PNG data URL', () => {
    expect(pngFace(png)).toBe(png);
  });

  it('is never a path, an address, another type or something too large', () => {
    const refused = ['/etc/passwd', 'file:///tmp/a.png', 'https://example.com/a.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,../../a', `data:image/png;base64,${'A'.repeat(MAX_FACE_CHARS)}`, 42, undefined];

    expect(refused.map(pngFace)).toEqual(refused.map(() => undefined));
  });
});
