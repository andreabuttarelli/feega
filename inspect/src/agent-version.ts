export type AgentVersion = { branch: string | null; folder: string; commit: string; unsaved: boolean };

const PREFIX = 'version: ';
const NO_BRANCH = 'no branch';
const UNSAVED = ' with unsaved changes';
const IN = ', in ';
const LINE = /^version: (.+?) at ([^ ]+)( with unsaved changes)?, in (.+)$/;

export const versionLine = (version: AgentVersion): string => `${PREFIX}${version.branch ?? NO_BRANCH} at ${version.commit}${version.unsaved ? UNSAVED : ''}${IN}${version.folder}`;

export function versionFrom(text: string): AgentVersion | null {
  const line = text.split('\n').find((row) => row.startsWith(PREFIX));
  const found = line ? LINE.exec(line) : null;
  if (!found) {
    return null;
  }
  const [, branch, commit, unsaved, folder] = found;

  return { branch: branch === NO_BRANCH ? null : branch, commit, folder, unsaved: unsaved !== undefined };
}
