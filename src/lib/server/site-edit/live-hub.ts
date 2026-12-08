import { github, keeperOf } from '$lib/server/cloud-vm/github';
import { cloudSecret, githubApp } from '$lib/server/cloud-vm/config';
import { heldGrantOf, keepRenewed } from '$lib/server/github-account/account';
import { orgGithubVault } from '$lib/server/repos/github-connections';
import type { SiteHub } from './repo-port';

export async function hubForOrg(orgId: string): Promise<SiteHub | null> {
  const app = githubApp();
  const vault = orgGithubVault();
  const secret = cloudSecret();
  const held = app ? await heldGrantOf({ cookie: undefined, secret, userId: orgId, vault }) : null;
  if (!app || !held) {
    return null;
  }
  const onRenew = (grant: typeof held.grant) => void keepRenewed({ vault, secret, held, grant }).catch((error) => console.error('github grant not kept', error));

  return github(keeperOf({ grant: held.grant, app, onRenew }));
}
