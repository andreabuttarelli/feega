import { ProviderKind, type SandboxProvider } from './provider';

export type Providers = Record<ProviderKind, SandboxProvider | null>;

type Config = { providers: Providers; current: ProviderKind; kindOf: (name: string) => Promise<ProviderKind | null> };

export class ProviderUnavailable extends Error {
  constructor(kind: ProviderKind) {
    super(`sandbox provider ${kind} is not configured`);
  }
}

export function routedProvider({ providers, current, kindOf }: Config): SandboxProvider {
  const configured = (): SandboxProvider[] => Object.values(providers).filter((one): one is SandboxProvider => one !== null);

  const pick = (kind: ProviderKind): SandboxProvider => {
    const one = providers[kind];
    if (!one) {
      throw new ProviderUnavailable(kind);
    }

    return one;
  };

  const owner = async (name: string): Promise<SandboxProvider> => pick((await kindOf(name)) ?? current);

  const merged = async <T>(each: (one: SandboxProvider) => Promise<T[]>): Promise<T[]> => (await Promise.all(configured().map(each))).flat();

  return {
    view: async (name) => (await owner(name)).view(name),
    create: async (spec) => pick(current).create(spec),
    adopt: async (from, spec) => {
      const target = pick(current);
      if (!target.adopt) {
        throw new Error(`sandbox provider ${current} does not support adopt`);
      }

      return target.adopt(from, spec);
    },
    stop: async (name) => (await owner(name)).stop(name),
    sleep: async (name) => (await owner(name)).sleep(name),
    start: async (name) => (await owner(name)).start(name),
    extend: async (name, ms) => (await owner(name)).extend(name, ms),
    retarget: async (name, policy) => (await owner(name)).retarget(name, policy),
    run: async (name, command) => (await owner(name)).run(name, command),
    write: async (name, path, content) => (await owner(name)).write(name, path, content),
    snapshotBytes: async (name) => (await owner(name)).snapshotBytes(name),
    sessions: async (name) => (await owner(name)).sessions(name),

    async remove(name) {
      const kind = await kindOf(name);
      const targets = kind ? [pick(kind)] : configured();

      await Promise.all(targets.map((one) => one.remove(name)));
    },

    async removeSpare(name) {
      const targets = configured().filter((one) => one.removeSpare);

      await Promise.all(targets.map((one) => one.removeSpare!(name)));
    },

    snapshots: () => merged((one) => one.snapshots()),
    dropSnapshot: async (id) => pick(ProviderKind.Vercel).dropSnapshot(id),
    tagged: (tags) => merged((one) => one.tagged(tags)),
    all: () => merged((one) => one.all())
  };
}
