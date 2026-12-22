import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentEventKind, type AgentEvent } from './agent-session';
import { coalesced, FRAME_MS } from './chunk-coalescer';

const text = (value: string): AgentEvent => ({ kind: AgentEventKind.Text, text: value });
const thought = (value: string): AgentEvent => ({ kind: AgentEventKind.Thought, text: value });
const done: AgentEvent = { kind: AgentEventKind.Done, reason: 'end_turn' };

describe('coalesced', () => {
  const sent: AgentEvent[] = [];
  const emit = coalesced((event) => void sent.push(event));

  beforeEach(() => {
    vi.useFakeTimers();
    sent.length = 0;
  });

  afterEach(() => vi.useRealTimers());

  it('joins chunks that arrive within one frame into one event', () => {
    emit(text('Hel'));
    emit(text('lo'));
    emit(text(' there'));
    expect(sent).toEqual([]);

    vi.advanceTimersByTime(FRAME_MS);

    expect(sent).toEqual([text('Hello there')]);
  });

  it('sends the first chunk of a quiet stream within one frame', () => {
    emit(text('Hi'));
    vi.advanceTimersByTime(FRAME_MS);

    expect(sent).toEqual([text('Hi')]);
  });

  it('a slow stream yields one event per frame', () => {
    emit(text('a'));
    vi.advanceTimersByTime(FRAME_MS);
    emit(text('b'));
    vi.advanceTimersByTime(FRAME_MS);

    expect(sent).toEqual([text('a'), text('b')]);
  });

  it('never joins text with thought', () => {
    emit(thought('hm'));
    emit(text('ok'));
    emit(thought('hmm'));
    vi.advanceTimersByTime(FRAME_MS);

    expect(sent).toEqual([thought('hm'), text('ok'), thought('hmm')]);
  });

  it('flushes the waiting text before any other event, keeping the order', () => {
    emit(text('before '));
    emit(text('the tool'));
    emit(done);

    expect(sent).toEqual([text('before the tool'), done]);
  });

  it('sends a non-text event at once when nothing waits', () => {
    emit({ kind: AgentEventKind.Notice, text: 'n' });

    expect(sent).toEqual([{ kind: AgentEventKind.Notice, text: 'n' }]);
  });

  it('sends nothing twice after the timer has fired', () => {
    emit(text('x'));
    vi.advanceTimersByTime(FRAME_MS);
    emit(done);

    expect(sent).toEqual([text('x'), done]);
  });

  it('hands over the text still waiting for the next frame when asked to flush', () => {
    emit(text('kept growing.'));

    emit.flush();

    expect(sent).toEqual([text('kept growing.')]);
  });
});
