export const SHOW_AFTER_MS = 2_000;
export const AWAY_AFTER_MS = 45_000;
export const PERSON_HERE_MS = 15_000;
export const APP_ANSWER_MS = 8_000;

const HTTP_UNAVAILABLE = 503;

export enum Cut {
  None = 'none',
  Waiting = 'waiting',
  Away = 'away',
  Asleep = 'asleep',
  Opening = 'opening',
  Over = 'over'
}

export enum Probe {
  Ended = 'ended',
  HostAway = 'host-away',
  Unclear = 'unclear'
}

export async function probeSession(send: typeof fetch): Promise<Probe> {
  try {
    const { type, status } = await send('/', { redirect: 'manual', cache: 'no-store', headers: { accept: '*/*' } });
    if (type === 'opaqueredirect') {
      return Probe.Ended;
    }

    return status === HTTP_UNAVAILABLE ? Probe.HostAway : Probe.Unclear;
  } catch {
    return Probe.Unclear;
  }
}

type Ports = {
  probe: () => Promise<Probe>;
  end: () => void;
  hurry: () => void;
  reopen: () => void;
  mayReopen: () => boolean;
  opening?: () => boolean;
  show: (cut: Cut) => void;
  now: () => number;
  after: (run: () => void, ms: number) => void;
};

export function sessionWatch({ probe, end, hurry, reopen, mayReopen, opening, show, now, after }: Ports) {
  let cut = Cut.None;
  let closedAt: number | null = null;
  let personAt = -Infinity;
  let over = false;
  let probing = false;

  const set = (next: Cut) => {
    cut = next;
    show(next);
  };

  function open() {
    set(Cut.Opening);
    reopen();
    after(() => cut === Cut.Opening && set(Cut.Asleep), APP_ANSWER_MS);
  }

  function ended() {
    if (over) {
      return;
    }

    over = true;
    if (!mayReopen()) {
      set(Cut.Over);
      return;
    }

    now() - personAt < PERSON_HERE_MS ? open() : set(Cut.Asleep);
  }

  async function look() {
    if (over || probing) {
      return;
    }

    probing = true;
    const found = await probe();
    probing = false;
    if (found === Probe.Ended && !over) {
      end();
      return;
    }
    if (found === Probe.HostAway && closedAt !== null && now() - closedAt >= AWAY_AFTER_MS) {
      set(Cut.Away);
    }
  }

  return {
    opened() {
      closedAt = null;
      over || set(Cut.None);
    },
    closed() {
      if (opening?.()) {
        return;
      }

      if (closedAt === null) {
        const at = now();
        closedAt = at;
        after(() => closedAt === at && cut === Cut.None && set(Cut.Waiting), SHOW_AFTER_MS);
      }
      void look();
    },
    ended,
    person() {
      personAt = now();
    },
    returned() {
      personAt = now();
      if (cut === Cut.Asleep) {
        open();
        return;
      }

      hurry();
      void look();
    },
    open
  };
}
