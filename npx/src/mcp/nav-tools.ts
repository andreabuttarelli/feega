import { z } from 'zod';
import { groupPages, movePin, pin, setPageOrder, setViewOrder, unpin } from '../../../inspect/src/host/nav/nav-ops';
import { navStore, type Changed } from '../../../inspect/src/host/nav/nav-store';
import { NavIcon, NavTargetKind } from '../../../inspect/src/host/nav/nav-spec';
import type { Tool } from './tools';

type Answer = (path: string, ask: { project?: string }) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder; defaults to the folder of the current editor');

export const NAV_INSTRUCTIONS = `The navigation of the Feega editor is one file, .feega/nav.json. Pin a view, a table or a page to the sidebar rail, order the views of the Data mode, and order and group the pages. Icons are a fixed set: ${Object.values(NavIcon).join(', ')}. Changes show live. The user can unpin and reorder by hand, which writes the same file, so read it with feega_nav_get before you change it and keep what you did not mean to touch.`;

const KIND = z.nativeEnum(NavTargetKind).describe('view (a Data mode dashboard), table (a content collection) or page (a route)');
const ID = z.string().describe('Id of the view or table, or the route of the page such as /pricing');

const done = (changed: Changed) => {
  if (!changed.ok) {
    throw new Error(changed.problem);
  }

  return { ok: true };
};

export function navTools(answer: Answer, cwd: string): Record<string, Tool> {
  async function storeOf(project?: string) {
    const reply = await answer('/root', { project }).catch(() => ({}) as Record<string, unknown>);

    return navStore(typeof reply.root === 'string' && reply.root !== '' ? reply.root : (project ?? cwd));
  }

  return {
    feega_nav_get: {
      description: 'The navigation manifest: pinned sidebar entries, the order of the views and the order and groups of the pages, with the entries that were ignored and why.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => (await storeOf(project)).read()
    },
    feega_nav_pin: {
      description: `Pin a view, a table or a page to the sidebar rail with a label and an icon. Pinning the same target again replaces the pin. ${NAV_INSTRUCTIONS}`,
      input: { kind: KIND, id: ID, label: z.string().describe('Name shown on hover'), icon: z.string().describe(`One of ${Object.values(NavIcon).join(', ')}`), position: z.number().int().min(0).optional().describe('Place in the rail, from 0; default the end'), project: PROJECT },
      run: async ({ kind, id, label, icon, position, project }: { kind: NavTargetKind; id: string; label: string; icon: NavIcon; position?: number; project?: string }) =>
        done(await (await storeOf(project)).change((nav) => pin(nav, { target: { kind, id }, label, icon }, position)))
    },
    feega_nav_unpin: {
      description: 'Remove a pin from the sidebar rail.',
      input: { kind: KIND, id: ID, project: PROJECT },
      run: async ({ kind, id, project }: { kind: NavTargetKind; id: string; project?: string }) => done(await (await storeOf(project)).change((nav) => unpin(nav, { kind, id })))
    },
    feega_nav_move_pin: {
      description: 'Move a pinned entry to a place in the rail, from 0.',
      input: { kind: KIND, id: ID, position: z.number().int().min(0), project: PROJECT },
      run: async ({ kind, id, position, project }: { kind: NavTargetKind; id: string; position: number; project?: string }) => done(await (await storeOf(project)).change((nav) => movePin(nav, { kind, id }, position)))
    },
    feega_nav_reorder_views: {
      description: 'Set the order of the views in the Data mode. Views you leave out follow in their own order.',
      input: { ids: z.array(z.string()).describe('View ids, first to last'), project: PROJECT },
      run: async ({ ids, project }: { ids: string[]; project?: string }) => done(await (await storeOf(project)).change((nav) => setViewOrder(nav, ids)))
    },
    feega_nav_reorder_pages: {
      description: 'Set the order of the pages in the pages list and in Flows. Pages you leave out follow in their own order.',
      input: { routes: z.array(z.string()).describe('Routes, first to last, such as /pricing'), project: PROJECT },
      run: async ({ routes, project }: { routes: string[]; project?: string }) => done(await (await storeOf(project)).change((nav) => setPageOrder(nav, routes)))
    },
    feega_nav_group_pages: {
      description: 'Group pages under titles in the pages list. A route is in one group at most; pages in no group stay on top. This replaces every group.',
      input: { groups: z.array(z.object({ title: z.string(), routes: z.array(z.string()) })), project: PROJECT },
      run: async ({ groups, project }: { groups: { title: string; routes: string[] }[]; project?: string }) => done(await (await storeOf(project)).change((nav) => groupPages(nav, groups)))
    }
  };
}
