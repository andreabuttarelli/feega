import { Keeper, LinkState, retryDelay } from './reconnect';

const STEADY_MS = 30_000;

export type Attached = { close?: () => void; closed: (handle: () => void) => unknown };

export type Opened<H extends Attached, R> = { host: H; show: () => R };

export type AttachingPorts<C, H extends Attached, R> = {
  id: (connection: C) => string;
  open: (connection: C) => Promise<Opened<H, R>>;
  lost: (connection: C, host: H) => void;
  retries: (connection: C) => boolean;
  stopped: (id: string) => boolean;
  sleep: (id: string) => (ms: number) => Promise<void>;
  wake: (id: string) => void;
  onState: (id: string, state: LinkState, note: string) => void;
  now: () => number;
};

export class Attaching<C, H extends Attached, R> {
  private live = new Map<string, { host: H; since: number; shown: R }>();
  private keeping = new Set<string>();
  private running = new Map<string, { asked: string; attempt: Promise<R> }>();
  private shortLived = new Map<string, number>();
  private again = new Map<string, number>();

  constructor(private current: () => AttachingPorts<C, H, R>) {}

  private get ports(): AttachingPorts<C, H, R> {
    return this.current();
  }

  use(connection: C): Promise<R> {
    const id = this.ports.id(connection);
    const asked = JSON.stringify(connection);
    const running = this.running.get(id);
    if (running?.asked === asked) {
      return running.attempt;
    }

    const attempt = (running ? running.attempt.catch(() => undefined) : Promise.resolve())
      .then(() => this.attach(connection))
      .finally(() => this.running.get(id)?.attempt === attempt && this.running.delete(id));
    this.running.set(id, { asked, attempt });

    return attempt;
  }

  keep(connection: C, pauseFirstMs = 0): void {
    const id = this.ports.id(connection);
    if (this.keeping.has(id)) {
      this.again.set(id, pauseFirstMs);
      pauseFirstMs || this.ports.wake(id);

      return;
    }

    this.keeping.add(id);
    void new Keeper({
      attempt: () => this.restore(connection),
      sleep: this.ports.sleep(id),
      onState: (state, note) => this.ports.onState(id, state, note),
      stopped: () => this.ports.stopped(id)
    })
      .run(pauseFirstMs)
      .finally(() => this.settled(connection, id));
  }

  private settled(connection: C, id: string): void {
    const pause = this.again.get(id);
    this.keeping.delete(id);
    this.again.delete(id);
    if (pause === undefined || this.live.has(id)) {
      return;
    }

    this.ports.onState(id, LinkState.Reconnecting, '');
    this.keep(connection, pause);
  }

  private restore(connection: C): Promise<R> {
    const held = this.live.get(this.ports.id(connection));

    return held ? Promise.resolve(held.shown) : this.use(connection);
  }

  private async attach(connection: C): Promise<R> {
    const id = this.ports.id(connection);
    const { host, show } = await this.ports.open(connection);
    const previous = this.live.get(id)?.host;
    const held = { host, since: this.ports.now(), shown: undefined as R };
    this.live.set(id, held);
    previous !== host && previous?.close?.();
    held.shown = show();
    host.closed(() => this.dropped(connection, host));

    return held.shown;
  }

  private dropped(connection: C, host: H): void {
    const id = this.ports.id(connection);
    const held = this.live.get(id);
    if (held?.host !== host) {
      return;
    }

    this.live.delete(id);
    if (this.ports.stopped(id)) {
      return;
    }

    this.ports.lost(connection, host);
    this.ports.retries(connection) && this.keep(connection, this.pauseFor(id, this.ports.now() - held.since));
  }

  private pauseFor(id: string, livedMs: number): number {
    const inARow = livedMs < STEADY_MS ? (this.shortLived.get(id) ?? 0) + 1 : 0;
    this.shortLived.set(id, inARow);

    return inARow ? retryDelay(inARow - 1) : 0;
  }
}
