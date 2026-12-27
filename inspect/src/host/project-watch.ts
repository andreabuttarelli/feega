import { existsSync, watch as nodeWatch } from 'node:fs';
import { join } from 'node:path';
import { isCrowded } from './crowded';
import { DATA_WATCHED, WATCHED, relativeOf } from './file-watch';
import { scanProject } from './project-scan';

export type Batch = { structure: string[]; content: string[] };

type Options = { debounceMs?: number };

const DEFAULT_DEBOUNCE_MS = 200;
const DATA_QUIET_MS = 80;
const DATA_MAX_WAIT_MS = 500;

export function watchProject(root: string, onBatch: (batch: Batch) => void, { debounceMs = DEFAULT_DEBOUNCE_MS }: Options = {}) {
  const structure = new Set<string>();
  const content = new Set<string>();
  const known = new Set<string>();
  const data = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dataTimer: ReturnType<typeof setTimeout> | null = null;
  let dataSince = 0;

  void scanProject(root, Infinity).then(({ sheets, sources }) => [...sheets, ...sources].forEach((full) => known.add(relativeOf(root, full))));

  function flush() {
    timer = null;
    const batch = { structure: [...structure], content: [...content].filter((path) => !structure.has(path)) };
    structure.clear();
    content.clear();
    onBatch(batch);
  }

  function flushData() {
    dataTimer = null;
    const files = [...data];
    data.clear();
    onBatch({ structure: files, content: [] });
  }

  function heardData(path: string) {
    data.add(path);
    dataTimer && clearTimeout(dataTimer);
    dataSince ||= Date.now();
    const wait = Math.min(DATA_QUIET_MS, Math.max(0, dataSince + DATA_MAX_WAIT_MS - Date.now()));
    dataTimer = setTimeout(() => ((dataSince = 0), flushData()), wait);
  }

  function heard(_event: string, name: string | Buffer | null) {
    const path = name ? relativeOf(root, join(root, String(name))) : '';
    if (!path || !(WATCHED(path) || DATA_WATCHED(path))) {
      return;
    }
    if (!WATCHED(path)) {
      heardData(path);

      return;
    }
    const exists = existsSync(join(root, path));
    const edited = exists && known.has(path);
    if (exists) {
      known.add(path);
    } else {
      known.delete(path);
    }
    (edited ? content : structure).add(path);
    timer ??= setTimeout(flush, debounceMs);
  }

  let handle: ReturnType<typeof nodeWatch> | null = null;
  try {
    handle = nodeWatch(root, { recursive: !isCrowded(root), persistent: false }, heard);
    handle.on('error', () => undefined);
  } catch {
    handle = null;
  }

  return {
    dispose() {
      handle?.close();
      handle = null;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      dataTimer && clearTimeout(dataTimer);
      dataTimer = null;
    }
  };
}
