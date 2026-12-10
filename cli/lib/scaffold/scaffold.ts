import { join } from 'node:path';
import type { Catalog } from '../../../packages/library/src/catalog';
import type { Files } from '../init';
import { projectName } from './compose';
import { projectFiles } from './project-files';
import { Step } from './step';
import type { Stack } from './stacks';
import type { Template } from './templates';

export type ScaffoldPorts = {
  occupied: (dir: string) => Promise<boolean>;
  write: (dir: string, files: Files) => Promise<void>;
  install: (dir: string, onLine: (line: string) => void) => Promise<void>;
};

export type ScaffoldAsk = { parent: string; stack: Stack; template: Template; name: string; catalog: Catalog };

export type Scaffolded = { ok: true; dir: string } | { ok: false; reason: string };

export type Progress = (step: Step, line?: string) => void;

export async function scaffoldProject({ parent, stack, template, name, catalog }: ScaffoldAsk, ports: ScaffoldPorts, progress: Progress): Promise<Scaffolded> {
  const dir = join(parent, projectName(name).slug);
  if (await ports.occupied(dir)) {
    return { ok: false, reason: `${dir} already has files. Pick another name or folder.` };
  }

  progress(Step.Files);
  const composed = await projectFiles({ stack, template, name, catalog }, () => progress(Step.Plugin));
  if (!composed.ok) {
    return composed;
  }

  try {
    await ports.write(dir, composed.files);
    progress(Step.Install);
    await ports.install(dir, (line) => progress(Step.Install, line));
  } catch (error) {
    return { ok: false, reason: (error as Error).message };
  }

  progress(Step.Done);
  return { ok: true, dir };
}
