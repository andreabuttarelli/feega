export enum GithubLink {
  Connected = 'connected',
  Disconnected = 'disconnected',
  Unavailable = 'unavailable'
}

export type GithubMenu = { link: GithubLink; login: string | null; settingsUrl: string };

export type PullState = { number: number; url: string; base: string; mergeable: boolean | null; state: string };

export type GithubApi = {
  githubUrl: string;
  github: () => Promise<GithubMenu>;
  pull: (repo: string, branch: string) => Promise<PullState | null>;
};

type Body = { state?: string; login?: string | null };

const GITHUB_SETTINGS_PATH = '/app/settings/github';

const LINK_OF: Record<string, GithubLink> = {
  connected: GithubLink.Connected,
  disconnected: GithubLink.Disconnected
};

export const githubSettingsUrl = (base: string): string => `${base}${GITHUB_SETTINGS_PATH}`;

export const githubMenuOf = (body: Body, base: string): GithubMenu => ({
  link: LINK_OF[body.state ?? ''] ?? GithubLink.Unavailable,
  login: body.login ?? null,
  settingsUrl: githubSettingsUrl(base)
});

export type GithubHostDeps = {
  api: Partial<GithubApi> | undefined;
  signedIn: () => Promise<boolean>;
  shown: (menu: GithubMenu) => unknown;
  openExternal: (url: string) => unknown;
};

export function githubHost({ api, signedIn, shown, openExternal }: GithubHostDeps) {
  const none = (): GithubMenu => ({ link: GithubLink.Unavailable, login: null, settingsUrl: api?.githubUrl ?? '' });

  async function menuOf(): Promise<GithubMenu> {
    if (!api?.github || !(await signedIn())) {
      return none();
    }

    return api.github().catch(none);
  }

  async function show(): Promise<void> {
    await shown(await menuOf());
  }

  function open(): void {
    if (api?.githubUrl) {
      openExternal(api.githubUrl);
    }
  }

  return { show, open };
}
