import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileVisibilityCache, githubVisibility, type ProjectPorts } from './project-meta';
import type { Git } from './review-link';

const ISO_DAY_LENGTH = 10;

const today = () => new Date().toISOString().slice(0, ISO_DAY_LENGTH);

export const nodeProjectPorts = (workspace: string, git: Git): ProjectPorts => ({
  git: (args) => git(args, workspace),
  readText: (path) => readFile(join(workspace, path), 'utf8').catch(() => null),
  exists: (path) => access(join(workspace, path)).then(() => true, () => false),
  visibilityOf: githubVisibility({ fetch, cache: fileVisibilityCache(), today })
});
