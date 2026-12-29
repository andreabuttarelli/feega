export enum Signal {
  Alive = 'alive',
  Lost = 'lost',
  Exited = 'exited'
}

export enum Step {
  None = 'none',
  Restarting = 'restarting',
  Reload = 'reload',
  Respawn = 'respawn',
  Backoff = 'backoff'
}

const MAX_RESPAWNS = 3;
const RESPAWN_WINDOW_MS = 60_000;

export class RestartWatch {
  private down = false;
  private respawns = 0;
  private lastExit = -Infinity;

  feed(signal: Signal, at: number): Step {
    if (signal === Signal.Alive) {
      return this.answered();
    }
    if (signal === Signal.Exited) {
      return this.exited(at);
    }
    return this.quiet();
  }

  private answered(): Step {
    if (!this.down) {
      return Step.None;
    }
    this.down = false;
    return Step.Reload;
  }

  private quiet(): Step {
    if (this.down) {
      return Step.None;
    }
    this.down = true;
    return Step.Restarting;
  }

  private exited(at: number): Step {
    if (at - this.lastExit >= RESPAWN_WINDOW_MS) {
      this.respawns = 0;
    }
    this.lastExit = at;
    this.down = true;
    if (this.respawns >= MAX_RESPAWNS) {
      return Step.Backoff;
    }
    this.respawns++;
    return Step.Respawn;
  }
}
