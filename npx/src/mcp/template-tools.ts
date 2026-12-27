import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { z } from 'zod';
import { projectFiles } from '../../../cli/lib/scaffold/project-files';
import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';
import type { Catalog } from '../../../packages/library/src/catalog';
import type { Tool } from './tools';

const MANIFEST = 'package.json';
const NEW_FILE = 'wx';
const HAS_APP = 'This folder already has a package.json. Change the app that is here instead.';

export function templateTools(dir: string, catalog: () => Promise<Catalog>): Record<string, Tool> {
  if (existsSync(join(dir, MANIFEST))) {
    return {};
  }

  return {
    feega_template_start: {
      description: 'Write a starter app into this folder, which has no app yet. It never overwrites a file and installs nothing: install the packages after it, then change the pages to fit the request. Optional: you can also write the app from zero.',
      input: {
        template: z.nativeEnum(Template).describe('blank has one empty page'),
        stack: z.nativeEnum(Stack),
        name: z.string().optional().describe('Title of the app. Default: the name of the folder')
      },
      run: async ({ template, stack, name }: { template: Template; stack: Stack; name?: string }) => {
        if (existsSync(join(dir, MANIFEST))) {
          throw new Error(HAS_APP);
        }
        const made = await projectFiles({ template, stack, name: name ?? basename(dir), catalog: await catalog() });
        if (!made.ok) {
          throw new Error(made.reason);
        }
        const taken = Object.keys(made.files).filter((path) => existsSync(join(dir, path)));
        if (taken.length > 0) {
          throw new Error(`These files are already here: ${taken.join(', ')}. Write the app from zero around them.`);
        }
        for (const [path, text] of Object.entries(made.files)) {
          await mkdir(dirname(join(dir, path)), { recursive: true });
          await writeFile(join(dir, path), text, { flag: NEW_FILE });
        }

        return { files: Object.keys(made.files) };
      }
    }
  };
}
