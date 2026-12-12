import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { applyPlan, createVariant, staleReason, discardVariant, listVariants, overridesOf, writeOverride } from '../../../packages/source-map/src/variants-store';
import type { Tool } from './tools';

const ID = z.string().describe('Variant id, from feega_variant_list or feega_variant_create');

export function variantTools(root: string): Record<string, Tool> {
  return {
    feega_variant_create: {
      description: 'Start a design variant of a page: a named set of file overrides kept under .feega/variants, so an alternative can be explored without touching the real files. Write into it with feega_variant_write. The user sees it next to the base in Feega.',
      input: { name: z.string().describe('Short name, e.g. "Bold hero"'), route: z.string().optional().describe('Route of the page, default /') },
      run: async ({ name, route }: { name: string; route?: string }) => {
        const made = await createVariant(root, { name, routes: [route ?? '/'] });

        return { id: made.id, name: made.name, routes: made.routes };
      }
    },
    feega_variant_list: {
      description: 'The design variants of this project with the files each one overrides.',
      input: {},
      run: async () => ({ variants: await Promise.all((await listVariants(root)).map(async (m) => ({ id: m.id, name: m.name, routes: m.routes, files: await overridesOf(root, m.id) }))) })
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
