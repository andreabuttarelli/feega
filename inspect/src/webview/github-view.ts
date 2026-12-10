import { GithubLink, type GithubMenu } from '../host/github-account';

const ROW: Record<GithubLink, (menu: GithubMenu) => string | null> = {
  [GithubLink.Connected]: (menu) => `GitHub: connected as @${menu.login}`,
  [GithubLink.Disconnected]: () => 'Connect GitHub',
  [GithubLink.Unavailable]: () => null
};

export const githubRowOf = (menu: GithubMenu | null): string | null => (menu ? ROW[menu.link](menu) : null);
