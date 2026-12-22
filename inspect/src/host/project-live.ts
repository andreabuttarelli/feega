import { ToView, type ViewMessage } from '../messages';
import type { ComponentRow } from './component-list';
import type { PageRoute } from './page-route';
import { HEAD_MARKER, watchHead } from './head-watch';
import { watchProject, type Batch } from './project-watch';

type Deps = {
  appRoot: () => string;
  routes: () => Promise<PageRoute[]>;
  components: () => Promise<ComponentRow[]>;
  post: (message: ViewMessage) => void;
  touched?: (files: string[]) => void;
  debounceMs?: number;
};

enum Rescan {
  Routes = 'routes',
  All = 'all'
}

const signatureOf = (list: unknown[]) => JSON.stringify(list);

export function projectLive({ appRoot, routes, components, post, touched, debounceMs }: Deps) {
  let watching: { root: string; dispose: () => void } | null = null;
  let headWatching: { dispose: () => void } | null = null;
  let routesSeen: string | null = null;
  let componentsSeen: string | null = null;
  let version = 0;

  async function rescan(scope: Rescan) {
    const at = appRoot();
    if (routesSeen !== null) {
      const now = await routes();
      if (appRoot() !== at) {
        return;
      }
      if (signatureOf(now) !== routesSeen) {
        routesSeen = signatureOf(now);
        post({ kind: ToView.Routes, routes: now });
      }
    }
    if (componentsSeen !== null && scope === Rescan.All) {
      const now = await components();
      if (appRoot() !== at) {
        return;
      }
      if (signatureOf(now) !== componentsSeen) {
        componentsSeen = signatureOf(now);
        post({ kind: ToView.Components, components: now });
      }
    }
  }

  async function changed({ structure, content }: Batch) {
    version += 1;
    if (structure.length || content.length) {
      await rescan(structure.length ? Rescan.All : Rescan.Routes).catch(() => undefined);
    }
    touched?.([...structure, ...content]);
    const files = [...structure, ...content];
    if (files.length) {
      post({ kind: ToView.FilesChanged, files });
    }
  }

  function stop() {
    watching?.dispose();
    watching = null;
    headWatching?.dispose();
    headWatching = null;
  }

  return {
    version: () => version,
    reported: (files: string[]) => changed({ structure: files, content: [] }),
    routesSent: (list: PageRoute[]) => (routesSeen = signatureOf(list)),
    componentsSent: (list: ComponentRow[]) => (componentsSeen = signatureOf(list)),
    watch() {
      const root = appRoot();
      if (watching?.root === root) {
        return;
      }
      stop();
      watching = { root, ...watchProject(root, (batch) => void changed(batch), { debounceMs }) };
      headWatching = watchHead(root, () => void changed({ structure: [], content: [HEAD_MARKER] }));
    },
    dispose: stop
  };
}
