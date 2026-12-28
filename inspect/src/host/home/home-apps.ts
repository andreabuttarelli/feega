import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import type { HomeAi } from '../ai/home-ai';
import { appsHost, type AppsHostDeps } from '../apps-host';

export type HomeAppsDeps = Omit<AppsHostDeps, 'shown'> & { post: (message: ViewMessage) => unknown };

const KINDS = new Set<ToHost>([ToHost.AppsList, ToHost.AppsConnect, ToHost.AppsDisconnect]);

export function homeApps({ post, signedIn, ...deps }: HomeAppsDeps): HomeAi {
  let stopped = false;
  const apps = appsHost({
    ...deps,
    signedIn: () => signedIn().catch(() => false),
    shown: (view) => stopped || post({ kind: ToView.ConnectedApps, view })
  });

  const hear = async (message: HostMessage) => {
    if (message.kind === ToHost.AppsList) {
      return apps.list(message.filter);
    }
    if (message.kind === ToHost.AppsConnect) {
      return apps.connect(message.toolkit);
    }
    if (message.kind === ToHost.AppsDisconnect) {
      return apps.disconnect(message.toolkit, message.filter);
    }
  };

  const stop = async () => {
    stopped = true;
  };

  return { handles: (message) => KINDS.has(message.kind), hear, stop };
}
