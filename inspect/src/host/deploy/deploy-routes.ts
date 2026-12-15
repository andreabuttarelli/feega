import { DEPLOY_FILE, deployScriptOf, saveDeploy } from './deploy-script';
import { DEPLOY_GUIDE } from './deploy-prompt';

type Route = (query: URLSearchParams, body: unknown) => Promise<unknown>;

const EMPTY = 'Send the script as text.';

const scriptIn = (body: unknown): string | null => {
  const value = (body as Record<string, unknown> | null)?.script;

  return typeof value === 'string' && value.trim() ? value : null;
};

export const deployRoutes = (root: () => string): Record<string, Route> => ({
  '/deploy/script': async () => ({ script: deployScriptOf(root()), file: DEPLOY_FILE, guide: DEPLOY_GUIDE }),
  '/deploy/set': async (_query, body) => {
    const script = scriptIn(body);
    if (script === null) {
      return { error: EMPTY };
    }
    saveDeploy(root(), script);

    return { saved: DEPLOY_FILE };
  }
});
