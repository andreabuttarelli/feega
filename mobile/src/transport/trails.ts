export type Leg = { chat: string; project: string };

export type Trail = { id: string; legs: Leg[] };

export type TextStore = {
  load(): Promise<string | null>;
  save(text: string): Promise<unknown>;
};

export type TrailWatch = () => void;

export type Trails = {
  load(): Promise<void>;
  all(): Trail[];
  of(id: string): Trail | null;
  holding(chat: string): Trail | null;
  begin(id: string, leg: Leg): Promise<void>;
  move(id: string, leg: Leg): Promise<void>;
  forget(id: string): Promise<void>;
  forgetAll(): Promise<void>;
  watch(listener: () => void): TrailWatch;
};

const TRAIL_PREFIX = 'trail-';
const TRAIL_ID_CHARS = 8;

export const isTrail = (id: string): boolean => id.startsWith(TRAIL_PREFIX);

export const newTrailId = (): string => `${TRAIL_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 2 + TRAIL_ID_CHARS)}`;

const clone = (trail: Trail): Trail => ({
  id: trail.id,
  legs: trail.legs.map((leg) => ({ chat: leg.chat, project: leg.project }))
});

const isLeg = (value: unknown): value is Leg => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return typeof record.chat === 'string' && typeof record.project === 'string';
};

const parseTrail = (value: unknown): Trail | null => {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || !Array.isArray(record.legs)) {
    return null;
  }

  const legs = record.legs.filter(isLeg).map((leg) => ({ chat: leg.chat, project: leg.project }));
  if (legs.length === 0) {
    return null;
  }

  return { id: record.id, legs };
};

const parseAll = (raw: string | null): Trail[] => {
  if (raw === null) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map(parseTrail).filter((trail): trail is Trail => trail !== null);
  } catch {
    return [];
  }
};

export const trailsOf = (store: TextStore): Trails => {
  const entries = new Map<string, Trail>();
  const listeners = new Set<() => void>();
  let saving: Promise<void> = Promise.resolve();

  const notify = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const persist = (): Promise<void> => {
    const text = JSON.stringify([...entries.values()]);
    const next = saving
      .then(async () => {
        await store.save(text);
      })
      .catch(() => undefined);

    saving = next;

    return next;
  };

  return {
    async load(): Promise<void> {
      const loaded = parseAll(await store.load());

      for (const trail of loaded) {
        entries.has(trail.id) || entries.set(trail.id, trail);
      }

      notify();
    },

    all(): Trail[] {
      return [...entries.values()].map(clone);
    },

    of(id: string): Trail | null {
      const found = entries.get(id);

      return found ? clone(found) : null;
    },

    holding(chat: string): Trail | null {
      for (const trail of entries.values()) {
        if (trail.legs.some((leg) => leg.chat === chat)) {
          return clone(trail);
        }
      }

      return null;
    },

    begin(id: string, leg: Leg): Promise<void> {
      entries.set(id, { id, legs: [{ chat: leg.chat, project: leg.project }] });
      notify();

      return persist();
    },

    move(id: string, leg: Leg): Promise<void> {
      const current = entries.get(id);
      if (!current) {
        return Promise.resolve();
      }

      const last = current.legs[current.legs.length - 1];
      if (last.chat === leg.chat) {
        return Promise.resolve();
      }

      current.legs.push({ chat: leg.chat, project: leg.project });
      notify();

      return persist();
    },

    forget(id: string): Promise<void> {
      if (!entries.delete(id)) {
        return Promise.resolve();
      }

      notify();

      return persist();
    },

    forgetAll(): Promise<void> {
      entries.clear();
      notify();

      return persist();
    },

    watch(listener: () => void): TrailWatch {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    }
  };
};
