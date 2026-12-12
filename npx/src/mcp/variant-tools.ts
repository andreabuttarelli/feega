import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { applyPlan, createVariant, staleReason, discardVariant, listVariants, overridesOf, setShared, writeOverride } from '../../../packages/source-map/src/variants-store';
import { SharedChoice } from '../../../inspect/src/host/variant-choice';
import { variantToPage } from '../../../inspect/src/host/variant-page';
import { pageRouteOf } from '../../../inspect/src/webview/page-variant-menu';
import type { Tool } from './tools';

const ID = z.string().describe('Variant id, from feega_variant_list or feega_variant_create');

export function variantTools(root: string): Record<string, Tool> {
  return {
    feega_variant_create: {
      description: 'Start a design variant of a page: a named set of file overrides kept under .feega/variants, so an alternative can be explored without touching the real files. Write into it with feega_variant_write. The user sees it next to the base in Feega. It is local until shared.',
      input: { name: z.string().describe('Short name, e.g. "Bold hero"'), route: z.string().optional().describe('Route of the page, default /'), shared: z.boolean().optional().describe('Share with the team through git, default false: only on this machine') },
      run: async ({ name, route, shared }: { name: string; route?: string; shared?: boolean }) => {
        const made = await createVariant(root, { name, routes: [route ?? '/'], shared });

        return { id: made.id, name: made.name, routes: made.routes, shared: made.shared };
      }
    },
    feega_variant_list: {
      description: 'The design variants of this project with the files each one overrides.',
      input: {},
      run: async () => ({ variants: await Promise.all((await listVariants(root)).map(async (m) => ({ id: m.id, name: m.name, routes: m.routes, shared: m.shared, files: await overridesOf(root, m.id) }))) })
    },
    feega_variant_share: {
      description: 'Share a variant with the team, or take it back to this machine only. A shared variant folder shows up in git changes to commit and push; teammates see it after they pull.',
      input: { id: ID, shared: z.boolean().optional().describe('true to share (default), false to keep it local') },
      run: async ({ id, shared = true }: { id: string; shared?: boolean }) => {
        const made = await setShared(root, id, shared);

        return { id, shared: made.shared };
      }
    },
    feega_variant_write: {
      description: 'Write the full new contents of a project file into a variant. The real file is not changed; the variant preview shows it. Paths are relative to the project.',
      input: { id: ID, file: z.string().describe('Project-relative path of the file'), content: z.string().describe('Full contents of the file in this variant') },
      run: async ({ id, file, content }: { id: string; file: string; content: string }) => {
        await writeOverride(root, id, file, content);

        return { id, file };
      }
    },
    feega_variant_apply: {
      description: 'Make a variant real: write its files into the project as one reviewable change, then delete the variant. Refuses when a file changed since the variant began.',
      input: { id: ID },
      run: async ({ id }: { id: string }) => {
        const plan = await applyPlan(root, id);
        if (!plan.ok) {
          throw new Error(staleReason(plan.conflicts));
        }
        for (const change of plan.changes) {
          await mkdir(dirname(join(root, change.path)), { recursive: true });
          await writeFile(join(root, change.path), change.after);
        }
        await discardVariant(root, id);

        return { applied: plan.changes.map((c) => c.path) };
      }
    },
    feega_variant_to_page: {
      description: 'Save a variant as a new page: its page becomes a new route (default <route>-<variant-name>, e.g. /pricing-variant-a) and the original page is untouched, then the variant is deleted. When the variant also changes shared components, components "copy" (default) writes copies for the new page and "everywhere" applies the changes to the real components. Refuses when the route exists or a file changed since the variant began.',
      input: { id: ID, route: z.string().optional().describe('Route of the new page, e.g. /pricing-b'), components: z.nativeEnum(SharedChoice).optional().describe('What to do with changed components: copy (default) or everywhere') },
      run: async ({ id, route, components }: { id: string; route?: string; components?: SharedChoice }) => {
        const from = (await listVariants(root)).find((m) => m.id === id);
        const plan = await variantToPage(root, { id, route: route ?? pageRouteOf(from?.routes[0] ?? '/', from?.name ?? id), shared: components ?? SharedChoice.Copy });
        if (!plan.ok) {
          throw new Error(plan.reason);
        }
        for (const change of plan.changes) {
          await mkdir(dirname(join(root, change.path)), { recursive: true });
          await writeFile(join(root, change.path), change.after);
        }
        await discardVariant(root, id);

        return { route: plan.route, written: plan.changes.map((c) => c.path) };
      }
    },
    feega_variant_discard: {
      description: 'Delete a design variant and its overrides. The real files are untouched.',
      input: { id: ID },
      run: async ({ id }: { id: string }) => {
        await discardVariant(root, id);

        return { discarded: id };
      }
    }
  };
}
