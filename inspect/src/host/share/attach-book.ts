import { EventLog, Resume, type Hello, type Logged, type LogLimits } from '../../../../packages/share-protocol/src/attach';

export type Session = { session: string; userId: string; log: EventLog; live: Map<string, string>; ownerSeen: boolean; expire: ReturnType<typeof setTimeout> | null };

export type Plan = { mode: Resume; session: Session; events: Logged[]; dropped: Session[] };

export type BookDeps = { limits: LogLimits; now: () => number; id: () => string; perUser: number };

export function attachBook({ limits, now, id, perUser }: BookDeps) {
  const sessions = new Map<string, Session>();

  const ofUser = (userId: string) => [...sessions.values()].filter((session) => session.userId === userId);

  const fresh = (userId: string): Session => {
    const session: Session = { session: id(), userId, log: new EventLog(limits, now), live: new Map(), ownerSeen: false, expire: null };
    sessions.set(session.session, session);

    return session;
  };

  const find = (session: string, userId: string): Session | undefined => {
    const found = sessions.get(session);

    return found?.userId === userId ? found : undefined;
  };

  const forget = (session: Session) => void sessions.delete(session.session);

  const crowded = (userId: string): Session[] => {
    const surplus = ofUser(userId).slice(0, Math.max(0, ofUser(userId).length - perUser));
    surplus.forEach(forget);

    return surplus;
  };

  function attach(userId: string, hello: Pick<Hello, 'session' | 'seq'>): Plan {
    const known = hello.session ? find(hello.session, userId) : undefined;
    const since = known && !known.ownerSeen ? known.log.since(hello.seq ?? 0) : null;
    if (known && since?.covered) {
      return { mode: Resume.Events, session: known, events: since.events, dropped: [] };
    }

    known && forget(known);
    const session = fresh(userId);

    return { mode: hello.session ? Resume.Snapshot : Resume.Fresh, session, events: [], dropped: [...(known ? [known] : []), ...crowded(userId)] };
  }

  return { attach, find, forget, count: (userId: string) => ofUser(userId).length };
}

export type AttachBook = ReturnType<typeof attachBook>;
