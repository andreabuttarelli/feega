import { DeployTarget } from '../../messages';
import { deployGuide } from './deploy-prompt';
import { DEPLOY_FILE, deployScriptOf, saveDeploy } from './deploy-script';

type Route = (query: URLSearchParams, body: unknown) => Promise<unknown>;

const EMPTY = 'Send the script as text.';

const fieldOf = (body: unknown, field: string): unknown => (body as Record<string, unknown> | null)?.[field];

const targetOf = (value: unknown): DeployTarget => (Object.values(DeployTarget).includes(value as DeployTarget) ? (value as DeployTarget) : DeployTarget.Production);

const scriptIn = (body: unknown): string | null => {
  const value = fieldOf(body, 'script');

  return typeof value === 'string' && value.trim() ? value : null;
};

export const deployRoutes = (root: () => string): Record<string, Route> => ({
  '/deploy/script': async (query) => {
    const target = targetOf(query.get('target'));

    return { target, script: deployScriptOf(root(), target), file: DEPLOY_FILE[target], guide: deployGuide(target) };
  },
  '/deploy/set': async (_query, body) => {
    const script = scriptIn(body);
    if (script === null) {
      return { error: EMPTY };
    }
    const target = targetOf(fieldOf(body, 'target'));
    saveDeploy(root(), target, script);

    return { saved: DEPLOY_FILE[target] };
  }
});
