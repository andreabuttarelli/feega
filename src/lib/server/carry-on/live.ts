import { env } from '$env/dynamic/private';
import { carryOnEnabled } from '../../../../packages/carry-on/src/flag';
import { githubWrite } from '../cloud-sandbox/github-write';
import { teamInstallationUrl } from '../github-account/team-live';
import { hubForOrg } from '../site-edit/live-hub';
import type { CarryServer } from './handlers';

export const liveCarry = (): CarryServer => ({
  enabled: carryOnEnabled(env),
  hubFor: async (orgId) => {
    const hub = await hubForOrg(orgId);
    if (!hub) {
      return null;
    }

    return { gh: githubWrite({ token: hub.token }), port: { installations: hub.writeInstallations, repos: hub.installationRepos } };
  },
  installUrl: teamInstallationUrl
});
