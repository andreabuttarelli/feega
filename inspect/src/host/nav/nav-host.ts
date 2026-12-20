import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { navStore } from './nav-store';

type NavMessage = Extract<HostMessage, { kind: ToHost.Nav | ToHost.NavWrite }>;
type Deps = { root: () => string; post: (message: ViewMessage) => unknown };

export function navHost({ root, post }: Deps) {
  async function send(problem?: string) {
    const { nav, ignored } = await navStore(root()).read();
    post({ kind: ToView.NavState, nav, ignored, ...(problem && { problem }) });
  }

  async function handle(m: NavMessage) {
    if (m.kind === ToHost.Nav) {
      return send();
    }
    const written = await navStore(root()).replace(m.nav);

    return send(written.ok ? undefined : written.problem);
  }

  return { handle };
}
