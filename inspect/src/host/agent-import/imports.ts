import { toAgentDef, sourceHash, type Providers } from '../../agents/agent-import/map';
import { viewOf, type Found, type FoundView } from '../../agents/agent-import/found';
import type { AgentDef } from '../../agents/agent-def';
import { loadAgents, saveAgent } from '../agent-files';
import { scanAgents } from './scan';

export type IgnoredStore = { load: () => string[]; save: (refs: string[]) => unknown };

export type ImportsDeps = { root: string; home: string; installed: () => string[]; fallback: () => string; ignored: IgnoredStore };

export type AgentImports = {
  found: () => Promise<FoundView[]>;
  ignored: () => Promise<FoundView[]>;
  restore: (refs: string[]) => Promise<void>;
  add: (refs: string[]) => Promise<void>;
  ignore: (refs: string[]) => Promise<void>;
  sync: () => Promise<boolean>;
};

const providersOf = (deps: ImportsDeps): Providers => ({ installed: deps.installed(), fallback: deps.fallback() });

const importedRefs = (agents: AgentDef[]): Set<string> => new Set(agents.flatMap((agent) => (agent.source ? [agent.source] : [])));

export function agentImports(deps: ImportsDeps): AgentImports {
  const scan = () => scanAgents({ root: deps.root, home: deps.home });

  async function found(): Promise<FoundView[]> {
    const imported = importedRefs(await loadAgents(deps.root));
    const ignored = new Set(deps.ignored.load());

    return (await scan()).filter((each) => !imported.has(each.ref) && !ignored.has(each.ref)).map(viewOf);
  }

  async function ignored(): Promise<FoundView[]> {
    const imported = importedRefs(await loadAgents(deps.root));
    const skipped = new Set(deps.ignored.load());

    return (await scan()).filter((each) => !imported.has(each.ref) && skipped.has(each.ref)).map(viewOf);
  }

  async function restore(refs: string[]) {
    const back = new Set(refs);
    await deps.ignored.save(deps.ignored.load().filter((ref) => !back.has(ref)));
  }

  async function add(refs: string[]) {
    const agents = await loadAgents(deps.root);
    const imported = importedRefs(agents);
    const wanted = new Set(refs);
    const taken = agents.map((agent) => agent.slug);
    const fresh = (await scan()).filter((each) => wanted.has(each.ref) && !imported.has(each.ref));

    for (const each of fresh) {
      const def = toAgentDef(each, taken, providersOf(deps));
      taken.push(def.slug);
      await saveAgent(deps.root, def);
    }
  }

  async function ignore(refs: string[]) {
    await deps.ignored.save([...new Set([...deps.ignored.load(), ...refs])]);
  }

  async function sync(): Promise<boolean> {
    const agents = (await loadAgents(deps.root)).filter((agent) => agent.source);
    if (agents.length === 0) {
      return false;
    }
    const byRef = new Map((await scan()).map((each): [string, Found] => [each.ref, each]));
    const stale = agents.filter((agent) => {
      const source = byRef.get(agent.source!);

      return source && sourceHash(source) !== agent.synced;
    });
    for (const agent of stale) {
      const next = toAgentDef(byRef.get(agent.source!)!, [], providersOf(deps));
      await saveAgent(deps.root, { ...agent, name: next.name, role: next.role, instructions: next.instructions, synced: next.synced, note: next.note });
    }

    return stale.length > 0;
  }

  return { found, ignored, restore, add, ignore, sync };
}
