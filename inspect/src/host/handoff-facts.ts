import { Code, type HandoffFacts, type SiteGuess } from './handoff-types';
import { planCode } from './invite/code-plan';
import type { Files } from './invite/files';
import { keyNamesOf } from './invite/project-facts';
import { detectSites } from './invite/site-detect';

export { Code, type HandoffFacts, type SiteGuess };

export type FactsPorts = {
  signedIn: () => Promise<boolean>;
  files: Files;
  feega: string;
  studio: () => Promise<string | null>;
  role: () => Promise<string | null>;
};

const orNone = (ask: () => Promise<string | null>): Promise<string | null> => ask().catch(() => null);

type Plan = Awaited<ReturnType<typeof planCode>> | null;

const codeOf = (plan: Plan): Code => (plan && plan.framework !== null && plan.edits.length === 0 && plan.problems.length === 0 ? Code.Installed : Code.Missing);

export async function handoffFacts(ports: FactsPorts): Promise<HandoffFacts> {
  const [sites, plan, keyNames] = await Promise.all([detectSites(ports.files), planCode(ports.files, ports.feega).catch(() => null), keyNamesOf(ports.files).catch(() => [])]);
  const project = { site: sites[0]?.origin ?? null, sites, code: codeOf(plan), keyNames, framework: plan?.framework ?? null, headers: plan?.headers ?? null, feega: ports.feega };
  if (!(await ports.signedIn())) {
    return { ...project, studio: null, role: null };
  }
  const [studio, role] = await Promise.all([orNone(ports.studio), orNone(ports.role)]);

  return { ...project, studio, role };
}
