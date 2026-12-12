import type { PageRoute } from '../page-route';
import type { VariantsView } from '../page-variants';
import { agentLoop, type AgentLoop } from './loop-host';
import { pageProbe } from './page-probe';

export type SessionLoopDeps = {
  root: () => string;
  appUrl: () => string | null;
  variants: () => Promise<VariantsView>;
  pages: () => Promise<PageRoute[]>;
};

export function sessionLoop({ root, appUrl, variants, pages }: SessionLoopDeps): { loop: AgentLoop; close: () => Promise<void> } {
  const probe = pageProbe();

  const variantUrl = async (id: string): Promise<string | null> => (await variants()).rows.find((row) => row.id === id)?.url ?? null;

  const routes = async (): Promise<string[]> => (await pages()).filter((page) => !page.dynamic).map((page) => page.route);

  return { loop: agentLoop({ probe, base: appUrl, variantUrl, routes, root }), close: () => probe.close() };
}
