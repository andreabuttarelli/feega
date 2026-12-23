export type ShareVisibility = 'link' | 'org';

export type ShareRequest = { dir: string; projectName?: string; editorUrl: string; appUrl?: string; appNow?: () => string | null; visibility?: ShareVisibility; teamProjectId?: string; repo?: string };

export type ShareInfo = { id: string; url: string; expiresAt: string };

export type ShareHost = {
  start: (request: ShareRequest) => Promise<ShareInfo>;
  stop: (id: string) => Promise<void>;
};
