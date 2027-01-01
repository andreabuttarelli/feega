export enum HostKind {
  Local = 'local',
  Cloud = 'cloud'
}

export type CloudNewerResult = { newer: boolean; rev: string | null; path?: string };

export type CloudNewerView = { project: string; url: string; rev: string };

export type CloudNewerApi = {
  cloudNewer?: (projectId: string) => Promise<CloudNewerResult>;
  sandboxUrl?: (projectId: string) => string;
};

type Dismissals = Record<string, string>;

export type CloudNewerDeps = {
  api: CloudNewerApi | undefined;
  projectId: () => string | null;
  host: HostKind;
  dismissed: { read: () => Dismissals; keep: (all: Dismissals) => void };
  post: (view: CloudNewerView | null) => void;
};

const DEFAULT_BASE = 'https://oh.feega.app';

export function cloudNewerHost(deps: CloudNewerDeps) {
  let view: CloudNewerView | null = null;
  const seenChats = new Set<string>();

  const show = (): void => {
    if (deps.host === HostKind.Cloud) {
      return;
    }

    deps.post(view);
  };

  async function check(knownId?: string): Promise<void> {
    if (deps.host === HostKind.Cloud) {
      return;
    }

    const ask = deps.api?.cloudNewer;
    const id = knownId ?? deps.projectId();
    if (!ask || !id) {
      return;
    }

    let result: CloudNewerResult;
    try {
      result = await ask(id);
    } catch {
      return;
    }

    if (!result.newer || !result.rev) {
      if (view) {
        view = null;
        deps.post(null);
      }

      return;
    }

    if (result.rev === deps.dismissed.read()[id] || result.rev === view?.rev) {
      return;
    }

    const url = deps.api?.sandboxUrl ? deps.api.sandboxUrl(id) : `${DEFAULT_BASE}${result.path ?? `/app/sandbox/${id}`}`;
    view = { project: id, url, rev: result.rev };
    deps.post(view);
  }

  function chatSent(chatId?: string): void {
    const key = chatId ?? '';
    if (seenChats.has(key)) {
      return;
    }

    seenChats.add(key);
    void check();
  }

  function dismiss(): void {
    if (!view) {
      return;
    }

    deps.dismissed.keep({ ...deps.dismissed.read(), [view.project]: view.rev });
    view = null;
    deps.post(null);
  }

  return { check, chatSent, dismiss, show };
}
