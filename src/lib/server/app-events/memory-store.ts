import { configKeyOf, Queued, type AppEvent, type AppStore, type HeldTrigger, type Subscription } from './store';

export type MemoryStore = AppStore & { queued: AppEvent[]; hooks: Record<string, { hookId: string; hostId: string; orgId: string; routineId: string }> };

export function memoryStore(): MemoryStore {
  const subs: Subscription[] = [];
  const held: HeldTrigger[] = [];
  const queued: AppEvent[] = [];
  const hooks: MemoryStore['hooks'] = {};
  const seen = new Set<string>();

  return {
    queued,
    hooks,
    subscriptions: async (orgId) => subs.filter((sub) => sub.orgId === orgId),
    replaceHost: async (hostId, orgId, next) => {
      subs.splice(0, subs.length, ...subs.filter((sub) => !(sub.hostId === hostId && sub.orgId === orgId)), ...next);
    },
    triggers: async (orgId) => held.filter((one) => one.orgId === orgId),
    triggerById: async (id) => held.find((one) => one.triggerId === id) ?? null,
    addTrigger: async (one) => void held.push(one),
    dropTrigger: async (id) => void held.splice(0, held.length, ...held.filter((one) => one.triggerId !== id)),
    subscribers: async (one) =>
      subs
        .filter((sub) => sub.orgId === one.orgId && sub.toolkit === one.toolkit && sub.slug === one.slug && configKeyOf(sub.config) === one.configKey)
        .flatMap((sub) => {
          const hook = Object.values(hooks).find((each) => each.hostId === sub.hostId && each.routineId === sub.routineId && each.orgId === one.orgId);

          return hook ? [{ hookId: hook.hookId, hostId: hook.hostId, routineId: hook.routineId }] : [];
        }),
    orgs: async () => [...new Set([...subs.map((sub) => sub.orgId), ...held.map((one) => one.orgId)])],
    queue: async (event) => {
      const key = `${event.hookId}|${event.dedupe}`;
      if (seen.has(key)) {
        return Queued.Replayed;
      }
      seen.add(key);
      queued.push(event);

      return Queued.Queued;
    }
  };
}
