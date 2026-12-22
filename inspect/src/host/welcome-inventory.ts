import { answer } from '../../../packages/boards/src/files';
import { dashboardStore } from './data/dashboard-store';
import { loadFlows } from './flow-files';
import type { Inventory } from './welcome-host';

export async function inventoryOf(root: string): Promise<Inventory> {
  const [flows, boards, views] = await Promise.all([loadFlows(root), answer(root, { op: 'list' }), dashboardStore(root).list()]);

  return { flows: flows.map(({ flow }) => ({ id: flow.slug, name: flow.name })), boards: (boards.ok ? (boards.boards ?? []) : []).map(({ id, title }) => ({ id, name: title })), views: views.filter(({ problem }) => !problem).map(({ id, title }) => ({ id, name: title })) };
}
