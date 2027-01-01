import type { Run } from '../state/runs';
import { Route, type BoardRef, type Imported, type Item, type Pictures, type FileView, type Proposal, type Roster, type Routine, type Session, type Subagent, type Thread, type Transport, type Unsubscribe, type Verdict, type Comments, type Restored, type Versions } from './types';

const NOT_CONNECTED = 'Connect a computer first.';

export class EmptyTransport implements Transport {
  readonly route = Route.Host;

  async listThreads(): Promise<Thread[]> {
    return [];
  }

  async history(): Promise<Item[]> {
    return [];
  }

  watch(): Unsubscribe {
    return () => undefined;
  }

  async send(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async start(): Promise<string> {
    throw new Error(NOT_CONNECTED);
  }

  async adopt(): Promise<string> {
    throw new Error(NOT_CONNECTED);
  }

  async proposals(): Promise<Proposal[]> {
    return [];
  }

  async answer(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async stop(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async unqueue(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async editQueued(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  subagents(_onChange: (rows: Subagent[]) => void): Unsubscribe {
    return () => undefined;
  }

  runs(_onChange: (rows: Run[]) => void): Unsubscribe {
    return () => undefined;
  }

  async applyRun(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async discardRun(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async files(): Promise<string[]> {
    return [];
  }

  async image(): Promise<{ uri: string }> {
    throw new Error(NOT_CONNECTED);
  }

  async file(_threadId: string, path: string): Promise<FileView> {
    return { ok: false, path, reason: 'Connect a computer first.' };
  }

  async showOnComputer(): Promise<void> {}

  async boards(): Promise<BoardRef[]> {
    return [];
  }

  async sessions(): Promise<Session[]> {
    return [];
  }

  async importSession(): Promise<Imported> {
    throw new Error(NOT_CONNECTED);
  }

  async retry(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async setFace(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async routines(): Promise<Routine[]> {
    throw new Error(NOT_CONNECTED);
  }

  async setRoutine(): Promise<Routine[]> {
    throw new Error(NOT_CONNECTED);
  }

  async rename(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async remove(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }


  detail(): Unsubscribe {
    return () => undefined;
  }

  async setDetail(): Promise<void> {}

  async roster(): Promise<Roster> {
    return { team: [], providers: [] };
  }

  async setAgentState(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  policy(): Unsubscribe {
    return () => undefined;
  }

  async setPolicy(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  setup(): Unsubscribe {
    return () => undefined;
  }

  async setConfig(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async setMode(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async upgrade(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async switchAgent(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async decide(_id: string, _verdict: Verdict, _say?: string): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  reviews(): Unsubscribe {
    return () => undefined;
  }

  async undo(): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }

  async versions(): Promise<Versions> {
    throw new Error(NOT_CONNECTED);
  }

  async restore(): Promise<Restored> {
    throw new Error(NOT_CONNECTED);
  }

  async comments(): Promise<Comments> {
    throw new Error(NOT_CONNECTED);
  }

  async answerComment(): Promise<Comments> {
    throw new Error(NOT_CONNECTED);
  }

  async pictures(_id: string): Promise<Pictures> {
    throw new Error(NOT_CONNECTED);
  }
}
