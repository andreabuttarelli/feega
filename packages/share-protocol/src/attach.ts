export const ATTACH_VERSION = 1;
export const VERSIONS_BEHIND = 2;
export const LOG_WINDOW_MS = 10 * 60 * 1000;
export const LOG_MAX_BYTES = 5 * 1024 * 1024;
export const SEQ_KEY = '@seq';

export enum AttachKind {
  Hello = 'attach-hello',
  Ready = 'attach-ready',
  Refused = 'attach-refused'
}

export enum Resume {
  Fresh = 'fresh',
  Events = 'events',
  Snapshot = 'snapshot'
}

export enum Refusal {
  UpdateHost = 'update-host',
  UpdateClient = 'update-client'
}

export enum Outcome {
  Fresh = 'fresh',
  Resumed = 'resumed',
  Rebuild = 'rebuild',
  UpdateHost = 'update-host',
  UpdateClient = 'update-client'
}

export type Hello = { version: number; session?: string; seq?: number };

export type Ready = { kind: AttachKind.Ready; version: number; session: string; mode: Resume; seq: number };

export type Refused = { kind: AttachKind.Refused; reason: Refusal; version?: number };

export type Negotiated = { ok: true; version: number } | { ok: false; refusal: Refusal };

export type Logged = { seq: number; text: string };

export type Since = { covered: true; events: Logged[] } | { covered: false };

export type LogLimits = { windowMs: number; maxBytes: number };

export const DEFAULT_LIMITS: LogLimits = { windowMs: LOG_WINDOW_MS, maxBytes: LOG_MAX_BYTES };

const encoder = new TextEncoder();
const SESSION_MAX_CHARS = 64;
const SEQ_PREFIX = new RegExp(`^\\{"${SEQ_KEY}":(\\d+)([,}])`);

export function negotiate(client: number, host: number): Negotiated {
  if (client - host > VERSIONS_BEHIND) {
    return { ok: false, refusal: Refusal.UpdateHost };
  }

  if (host - client > VERSIONS_BEHIND) {
    return { ok: false, refusal: Refusal.UpdateClient };
  }

  return { ok: true, version: Math.min(client, host) };
}

export function helloOf(raw: { kind?: unknown; version?: unknown; session?: unknown; seq?: unknown }): Hello | null {
  const { version, session, seq } = raw;
  if (!Number.isInteger(version) || (version as number) < 1) {
    return null;
  }

  if (seq !== undefined && (!Number.isInteger(seq) || (seq as number) < 0)) {
    return null;
  }

  const named = typeof session === 'string' && session !== '' && session.length <= SESSION_MAX_CHARS;

  return { version: version as number, ...(named && { session }), ...(seq !== undefined && { seq: seq as number }) };
}

export const seqText = (seq: number, text: string): string => (text === '{}' ? `{"${SEQ_KEY}":${seq}}` : `{"${SEQ_KEY}":${seq},${text.slice(1)}`);

export function unseq(text: string): { seq: number | null; text: string } {
  const found = SEQ_PREFIX.exec(text);
  if (!found) {
    return { seq: null, text };
  }

  const rest = text.slice(found[0].length);

  return { seq: Number(found[1]), text: found[2] === ',' ? `{${rest}` : `{}${rest}` };
}

type Kept = Logged & { at: number; bytes: number };

export class EventLog {
  private kept: Kept[] = [];
  private total = 0;
  private last = 0;
  private floor = 0;

  constructor(
    private limits: LogLimits,
    private now: () => number
  ) {}

  head(): number {
    return this.last;
  }

  bytes(): number {
    return this.total;
  }

  append(text: string): number {
    this.last += 1;
    const bytes = encoder.encode(text).length;
    this.kept.push({ seq: this.last, text, at: this.now(), bytes });
    this.total += bytes;
    this.trim();

    return this.last;
  }

  since(seq: number): Since {
    this.trim();
    if (seq > this.last || seq < this.floor) {
      return { covered: false };
    }

    return { covered: true, events: this.kept.filter((event) => event.seq > seq).map(({ seq, text }) => ({ seq, text })) };
  }

  private trim(): void {
    const oldest = this.now() - this.limits.windowMs;
    while (this.kept.length > 0 && (this.total > this.limits.maxBytes || this.kept[0].at < oldest)) {
      const dropped = this.kept.shift()!;
      this.total -= dropped.bytes;
      this.floor = dropped.seq;
    }
  }
}

export class AttachClient {
  private session: string | null = null;
  private last = 0;
  private waiting = false;

  constructor(private version: number = ATTACH_VERSION) {}

  hello(): { kind: AttachKind.Hello } & Hello {
    this.waiting = true;

    return { kind: AttachKind.Hello, version: this.version, ...(this.session && { session: this.session, seq: this.last }) };
  }

  ready(reply: Ready): { outcome: Outcome } {
    this.waiting = false;
    const agreed = negotiate(this.version, reply.version);
    if (!agreed.ok) {
      return { outcome: OUTCOME_OF[agreed.refusal] };
    }

    this.session = reply.session;
    if (reply.mode !== Resume.Events) {
      this.last = reply.seq;
    }

    return { outcome: RESUMED[reply.mode] };
  }

  refused(reply: Refused): { outcome: Outcome } {
    this.waiting = false;

    return { outcome: OUTCOME_OF[reply.reason] };
  }

  silent(): { outcome: Outcome } {
    this.waiting = false;

    return { outcome: Outcome.UpdateHost };
  }

  heard(text: string): { deliver: string | null } {
    if (this.waiting) {
      return { deliver: null };
    }

    const { seq, text: plain } = unseq(text);
    if (seq === null) {
      return { deliver: plain };
    }

    if (seq <= this.last) {
      return { deliver: null };
    }

    this.last = seq;

    return { deliver: plain };
  }
}

const OUTCOME_OF: Record<Refusal, Outcome> = { [Refusal.UpdateHost]: Outcome.UpdateHost, [Refusal.UpdateClient]: Outcome.UpdateClient };

const RESUMED: Record<Resume, Outcome> = { [Resume.Fresh]: Outcome.Fresh, [Resume.Events]: Outcome.Resumed, [Resume.Snapshot]: Outcome.Rebuild };
