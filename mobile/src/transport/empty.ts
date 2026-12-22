import { Route, type BoardRef, type Imported, type Item, type Session, type Subagent, type Proposal, type Thread, type Transport, type Unsubscribe, type Verdict } from './types';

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

  async files(): Promise<string[]> {
    return [];
  }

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

  detail(): Unsubscribe {
    return () => undefined;
  }

  async setDetail(): Promise<void> {}

  async decide(_id: string, _verdict: Verdict): Promise<void> {
    throw new Error(NOT_CONNECTED);
  }
}
