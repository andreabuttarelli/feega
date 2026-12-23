import type { FigmaFile } from '@feega/figma-components/figma-file';
import { planImport, type ImportPlan, type ImportRequest } from '@feega/figma-components/import-plan';
import { LINKS_FILE, parseLinks, serializeLinks } from '@feega/figma-components/links';

export type ProjectView = Omit<ImportRequest, 'file' | 'links' | 'decisions'>;

export type FigmaComponentsDeps = {
  enabled: () => boolean;
  file: () => Promise<FigmaFile>;
  project: () => Promise<ProjectView>;
  read: (path: string) => Promise<string | null>;
  write: (path: string, content: string) => Promise<void>;
};

export async function proposeComponents({ enabled, file, project, read }: FigmaComponentsDeps): Promise<ImportPlan | null> {
  if (!enabled()) {
    return null;
  }
  const links = parseLinks(await read(LINKS_FILE));

  return planImport({ ...(await project()), file: await file(), links });
}

export async function applyComponents({ enabled, write }: Pick<FigmaComponentsDeps, 'enabled' | 'write'>, plan: ImportPlan): Promise<number> {
  if (!enabled()) {
    return 0;
  }
  for (const { path, content } of plan.files) {
    await write(path, content);
  }
  await write(LINKS_FILE, serializeLinks(plan.links));

  return plan.files.length;
}
