import { AgentEventKind, type AgentEvent } from './agent-session';

export const FRAME_MS = 16;

type Streamed = Extract<AgentEvent, { kind: AgentEventKind.Text | AgentEventKind.Thought }>;

const isStreamed = (event: AgentEvent): event is Streamed => event.kind === AgentEventKind.Text || event.kind === AgentEventKind.Thought;

export const coalesced = (emit: (event: AgentEvent) => void): ((event: AgentEvent) => void) => {
  let waiting: Streamed | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (waiting === null) {
      return;
    }
    const event = waiting;
    waiting = null;
    emit(event);
  };

  return (event) => {
    if (!isStreamed(event)) {
      flush();
      emit(event);
      return;
    }
    if (waiting !== null && waiting.kind !== event.kind) {
      flush();
    }
    waiting = waiting === null ? event : { kind: event.kind, text: waiting.text + event.text };
    timer ??= setTimeout(flush, FRAME_MS);
  };
};
