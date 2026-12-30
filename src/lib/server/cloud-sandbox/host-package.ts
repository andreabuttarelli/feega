import changelog from '../../../../inspect/CHANGELOG.md?raw';

const PACKAGE = 'feega';
const IMAGE_TARBALL = /^\/vercel\/[A-Za-z0-9._-]+\.tgz$/;
const IMAGE_VERSION = /^\/vercel\/feega-host-(\d+\.\d+\.\d+)(?:-[A-Za-z0-9._-]+)?\.tgz$/;
const PINNED = /^feega@(\d+)\.(\d+)\.(\d+)$/;
const HEADING = /^## (\d+\.\d+\.\d+)\s*$/m;
const PARTS = 3;

export const isImageTarball = (pinned: string | undefined): boolean => IMAGE_TARBALL.test(pinned ?? '');

export const versionOfTarball = (path: string): string | null => IMAGE_VERSION.exec(path)?.[1] ?? null;

export const deployedVersionOf = (text: string): string => HEADING.exec(text)?.[1] ?? '';

export const deployedVersion = (): string => deployedVersionOf(changelog);

const partsOf = (version: string): number[] => version.split('.').map(Number);

function isOlder(pinned: number[], deployed: number[]): boolean {
  for (let at = 0; at < PARTS; at++) {
    if (pinned[at] !== deployed[at]) {
      return pinned[at] < deployed[at];
    }
  }

  return false;
}

export function hostPackageOf(pinned: string | undefined, deployed: string): string {
  if (pinned && isImageTarball(pinned)) {
    return pinned;
  }

  const match = PINNED.exec(pinned ?? '');
  if (!match || isOlder(partsOf(match.slice(1).join('.')), partsOf(deployed))) {
    return `${PACKAGE}@${deployed}`;
  }

  return pinned as string;
}
