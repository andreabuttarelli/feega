import { DEPLOY_FILE } from './deploy-script';

export const DEPLOY_GUIDE = `Write ${DEPLOY_FILE}: a POSIX sh script, run from the project root by the Publish button in Feega, that builds this app and deploys it to production the way this project already deploys (look at package.json scripts, CI workflows, vercel.json, netlify.toml, wrangler.toml, Dockerfile, fly.toml, a VPS over ssh, and the README). Use the CLIs and credentials already on this machine, never write secrets into the script, and stop on the first error (set -e). Print the live address (https://...) as the last line. Save it with the feega_deploy_set MCP tool, or write the file directly. Do not run the deploy yourself.`;

export const DEPLOY_PROMPT = `Set up one-click Publish for this project in Feega. ${DEPLOY_GUIDE} When it is saved, tell me what it does in two lines and which login, if any, I still need.`;
