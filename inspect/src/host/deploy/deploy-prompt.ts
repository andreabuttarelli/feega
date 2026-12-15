import { DeployTarget } from '../../messages';
import { DEPLOY_FILE } from './deploy-script';

const WHERE: Record<DeployTarget, string> = {
  [DeployTarget.Production]: 'to production',
  [DeployTarget.Staging]: 'to a staging or preview environment, never to production'
};

export const deployGuide = (target: DeployTarget) => `Write ${DEPLOY_FILE[target]}: a POSIX sh script, run from the project root by the Publish panel in Feega, that builds this app and deploys it ${WHERE[target]} the way this project already deploys (look at package.json scripts, CI workflows, vercel.json, netlify.toml, wrangler.toml, Dockerfile, fly.toml, a VPS over ssh, and the README). Use the CLIs and credentials already on this machine, never write secrets into the script, and stop on the first error (set -e). Print the live address (https://...) as the last line. Save it with the feega_deploy_set MCP tool (target ${target}), or write the file directly. Do not run the deploy yourself.`;

export const deployPrompt = (target: DeployTarget) => `Set up one-click ${target} deploys for this project in Feega. ${deployGuide(target)} When it is saved, tell me what it does in two lines and which login, if any, I still need.`;
