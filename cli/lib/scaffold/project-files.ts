import type { Catalog } from '../../../packages/library/src/catalog';
import { planInit } from '../init';
import { composeProject, type Composed } from './compose';
import { STACKS, type Stack } from './stacks';
import type { Template } from './templates';

export type ProjectFilesAsk = { stack: Stack; template: Template; name: string; catalog: Catalog };

export async function projectFiles(ask: ProjectFilesAsk, onPlugin: () => void = () => {}): Promise<Composed> {
  const composed = await composeProject(ask);
  if (!composed.ok || !STACKS[ask.stack].plugin) {
    return composed;
  }

  onPlugin();

  return { ok: true, files: { ...composed.files, ...planInit(composed.files).edits } };
}
