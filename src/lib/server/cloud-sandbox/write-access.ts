export enum Access {
  Allowed = 'allowed',
  NotInstalled = 'not-installed',
  NoContentsWrite = 'no-contents-write',
  RepoNotCovered = 'repo-not-covered',
  Suspended = 'suspended',
  Unknown = 'unknown'
}

export type Installation = { id: number; owner: string; url: string; contentsWrite: boolean; selection: 'all' | 'selected'; suspended: boolean };

export type AccessPort = {
  installations: () => Promise<Installation[]>;
  repos: (installationId: number) => Promise<string[]>;
};

const lower = (text: string): string => text.toLowerCase();

async function covers(port: AccessPort, installation: Installation, repo: string): Promise<boolean> {
  if (installation.selection === 'all') {
    return true;
  }

  return (await port.repos(installation.id)).some((name) => lower(name) === lower(repo));
}

export async function accessOf(port: AccessPort, repo: string): Promise<Access> {
  try {
    const owner = lower(repo.split('/')[0]);
    const theirs = (await port.installations()).filter((installation) => lower(installation.owner) === owner);
    if (theirs.length === 0) {
      return Access.NotInstalled;
    }

    const active = theirs.filter((installation) => !installation.suspended);
    if (active.length === 0) {
      return Access.Suspended;
    }

    const writing = active.filter((installation) => installation.contentsWrite);
    if (writing.length === 0) {
      return Access.NoContentsWrite;
    }

    for (const installation of writing) {
      if (await covers(port, installation, repo)) {
        return Access.Allowed;
      }
    }

    return Access.RepoNotCovered;
  } catch {
    return Access.Unknown;
  }
}
