export enum GithubBusy {
  Idle = 'idle',
  Disconnecting = 'disconnecting'
}

export enum GithubState {
  Connected = 'connected',
  Disconnected = 'disconnected',
  Unavailable = 'unavailable'
}

export type GithubStatus = {
  state: GithubState;
  login: string | null;
  avatar: string | null;
  installationCount: number;
  manageUrl: string | null;
  installUrl: string | null;
  addAccountUrl: string | null;
  connectPath: string;
};

type AppSlug = { slug: string };

type Connection = { login: string; avatar: string; installationIds: number[] };

export const GITHUB_SETTINGS_PATH = '/app/settings/github';
export const GITHUB_CONNECT_ENDPOINT = '/api/cloud/github';
export const GITHUB_CONNECT_PATH = `${GITHUB_CONNECT_ENDPOINT}?next=${encodeURIComponent(GITHUB_SETTINGS_PATH)}`;

export const DISCONNECT_PATH = '/api/cloud/github/logout';

const installUrlOf = (slug: string) => `https://github.com/apps/${slug}/installations/new`;
const addAccountUrlOf = (slug: string) => `https://github.com/apps/${slug}/installations/select_target`;
const manageUrlOf = (installationId: number) => `https://github.com/settings/installations/${installationId}`;

export function githubStatusOf(app: AppSlug | null, connection: Connection | null): GithubStatus {
  const installUrl = app ? installUrlOf(app.slug) : null;
  const addAccountUrl = app ? addAccountUrlOf(app.slug) : null;
  const base = { login: null, avatar: null, installationCount: 0, manageUrl: null, installUrl, addAccountUrl, connectPath: GITHUB_CONNECT_PATH };
  if (!app) {
    return { ...base, state: GithubState.Unavailable };
  }
  if (!connection) {
    return { ...base, state: GithubState.Disconnected };
  }

  const [first] = connection.installationIds;
  return {
    ...base,
    state: GithubState.Connected,
    login: connection.login,
    avatar: connection.avatar || null,
    installationCount: connection.installationIds.length,
    manageUrl: first === undefined ? installUrl : manageUrlOf(first)
  };
}
