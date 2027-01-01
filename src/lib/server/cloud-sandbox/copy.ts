import type { SupabaseClient } from '@supabase/supabase-js';
import type { SavedWork } from './autosave';
import { gunzipSync, gzipSync } from 'node:zlib';
import { CopyKind, filesGuard } from './bootstrap';
import { LEGACY_PLACE, pathsOf, type Place } from './places';
import { collectChanges, heldBySize, type Few, type Missing, type Run } from './collect';
import type { GithubSave } from './github-write';
import { pathspecExcludes } from '../../../../packages/carry-on/src/project-paths';
import type { Change } from './save-out';
import { SECRET_CONTENT_ERE, HeldReason, holdBack, type Held } from '../../../../packages/carry-on/src/secrets';

export const COPY_BUCKET = 'cloud-work-archives';
export const COPY_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const COPY_MAX_BYTES = 100_000_000;
export const COPY_CHUNK_CHARS = 340_000;

const LINK_TTL_S = 7 * 24 * 60 * 60;
const SECRET_PATHS = '(^|/)\\.env(\\.[^/]+)?$|\\.(pem|key|p12|pfx)$|(^|/)id_(rsa|ed25519|ecdsa)$';

export const copyMadeAtMs = (copy: { expiresAtMs: number }): number => copy.expiresAtMs - COPY_TTL_MS;

export function copyIsNewest(saved: SavedWork): boolean {
  if (!saved.copy) {
    return false;
  }

  return saved.lastSha === null || copyMadeAtMs(saved.copy) >= saved.autosave.savedAtMs;
}

export enum Write {
  New = 'new',
  Replace = 'replace'
}

export type CopyStore = {
  put: (path: string, bytes: Uint8Array, write?: Write) => Promise<void>;
  link: (path: string) => Promise<string>;
  remove: (path: string) => Promise<void>;
  list: (prefix: string) => Promise<{ path: string; updatedAtMs: number }[]>;
  read: (path: string) => Promise<Uint8Array>;
};

export type CopyResult = { ok: true; path: string; bytes: number; expiresAtMs: number; held?: Held[] } | { ok: false; message: string; tooBig?: boolean; missing?: Missing };

export type Delta = { base: string; files: { path: string; mode: string; base64: string }[]; deleted: string[] };

export type CopyAsk = { run: Run; store: CopyStore; orgId: string; projectId: string; nowMs: number; adding?: Adding; delta?: { gh: GithubSave; repo: string; baseSha: string; few?: Few } };

const DELTA_SUFFIX = '.json.gz';
const TREE_SUFFIX = '.tgz';

export const isDeltaPath = (path: string): boolean => path.endsWith(DELTA_SUFFIX);

export const kindOfCopy = (path: string): CopyKind => (isDeltaPath(path) ? CopyKind.Delta : CopyKind.Tree);

const deltaOf = (base: string, changes: Change[]): Delta => ({
  base,
  files: changes.flatMap((change) => ('deleted' in change ? [] : [{ path: change.path, mode: change.mode, base64: change.base64 }])),
  deleted: changes.filter((change) => 'deleted' in change).map((change) => change.path)
});

const OWN_COPY = /\/(\d+)\.(json\.gz|tgz)$/;

const isStored = async (store: CopyStore, path: string): Promise<boolean> => (await store.list(path)).some((entry) => entry.path === path);

const madeAt = (path: string): number => Number(OWN_COPY.exec(path)?.[1] ?? 0);

export async function baseOfCopy(store: CopyStore, path: string, fallback: string): Promise<string> {
  if (!isDeltaPath(path)) {
    return fallback;
  }

  try {
    return (JSON.parse(gunzipSync(await store.read(path)).toString()) as Delta).base || fallback;
  } catch {
    return fallback;
  }
}

export async function storedCopyOf(store: CopyStore, where: { orgId: string; projectId: string }, saved: SavedWork): Promise<string | null> {
  const named = saved.copy?.path ?? null;
  const listed = await store.list(`${where.orgId}/${where.projectId}/`).then((entries) => entries.map((entry) => entry.path), () => null);
  if (named && (listed === null || listed.includes(named))) {
    return named;
  }

  const newest = (listed ?? []).filter((path) => OWN_COPY.test(path) && path !== saved.aside?.path).sort((a, b) => madeAt(b) - madeAt(a))[0] ?? null;
  console.error(JSON.stringify({ event: 'saved_copy_missing', projectId: where.projectId, named, used: newest }));

  return newest;
}


const ENV_EXAMPLES = '(^|/)\\.env\\.([^/]+\\.)?(example|sample|template|dist)$';
const HELD_MARK = {
  [HeldReason.EnvFile]: 'held-env:',
  [HeldReason.KeyFile]: 'held-key:',
  [HeldReason.Content]: 'held-content:'
};

export enum Adding {
  Loose = 'loose',
  Strict = 'strict'
}

export const NOT_ADDED = 'not-added';

export function addScript(adding: Adding): string {
  const add = `git add -A -- . ${pathspecExcludes()} > /dev/null 2>&1`;

  return adding === Adding.Strict ? `${add} || { echo ${NOT_ADDED}; exit 0; }` : `${add} || true`;
}

const heldLines = (heldFile: string): string[] => [
  `{ git -c core.quotepath=off ls-files; git -c core.quotepath=off ls-files -o -i --exclude-standard --directory; } | { grep -E '${SECRET_PATHS}' || true; } | { grep -vE '${ENV_EXAMPLES}' || true; } | sed -E -e '/(^|\\/)\\.env/s/^/${HELD_MARK[HeldReason.EnvFile]}/' -e '/^${HELD_MARK[HeldReason.EnvFile]}/!s/^/${HELD_MARK[HeldReason.KeyFile]}/'`,
  `sed 's/^/${HELD_MARK[HeldReason.Content]}/' ${heldFile}`
];

function heldOf(output: string): Held[] {
  return output.split('\n').flatMap((line) => {
    const found = Object.entries(HELD_MARK).find(([, mark]) => line.startsWith(mark));

    return found ? [{ path: line.slice(found[1].length), reason: found[0] as HeldReason }] : [];
  });
}

const buildScript = (adding: Adding, place: Place = LEGACY_PLACE): string => {
  const p = pathsOf(place);

  return [
    `${filesGuard(place)} || exit 0`,
    `cd ${p.app}`,
    addScript(adding),
    `git -c core.quotepath=off ls-files | grep -vE '${SECRET_PATHS}' > ${p.copyList} || true`,
    `git -c core.quotepath=off ls-files | grep -E '${ENV_EXAMPLES}' >> ${p.copyList} || true`,
    `tr '\\n' '\\0' < ${p.copyList} | xargs -0 grep -lIE -e '${SECRET_CONTENT_ERE}' > ${p.copyHeld} 2> /dev/null || true`,
    `{ grep -vxFf ${p.copyHeld} ${p.copyList} || true; } | tar czf ${p.copyArchive} -T -`,
    ...heldLines(p.copyHeld),
    `rm -f ${p.copyList} ${p.copyHeld}`,
    `stat -c %s ${p.copyArchive}`
  ].join('\n');
};

const chunkScript = (file: string, index: number): string => `base64 -w0 ${file} | cut -c${index * COPY_CHUNK_CHARS + 1}-${(index + 1) * COPY_CHUNK_CHARS}`;

const failed = (message: string, tooBig = false): CopyResult => ({ ok: false, message, tooBig });

export async function readBase64(run: Run, file: string): Promise<string> {
  let joined = '';

  for (let index = 0; ; index++) {
    const part = (await run(chunkScript(file, index))).trim();
    joined += part;
    if (part.length < COPY_CHUNK_CHARS) {
      return joined;
    }
  }
}

async function deltaOut({ run, store, orgId, projectId, nowMs, delta }: CopyAsk & Required<Pick<CopyAsk, 'delta'>>, place: Place): Promise<CopyResult | null> {
  const base = await delta.gh.baseEntries(delta.repo, delta.baseSha).catch(() => null);
  if (!base) {
    return null;
  }

  const { changes, tooBig, missing } = await collectChanges(run, base, delta.few, place);
  if (missing) {
    return { ok: false, message: 'Most files are gone on the machine.', missing };
  }

  const { sent, held } = holdBack(changes);
  const bytes = gzipSync(JSON.stringify(deltaOf(delta.baseSha, sent)));
  if (bytes.length > COPY_MAX_BYTES) {
    return failed(`The copy would be ${Math.round(bytes.length / 1_000_000)} MB, over the ${COPY_MAX_BYTES / 1_000_000} MB limit.`, true);
  }

  const path = `${orgId}/${projectId}/${nowMs}${DELTA_SUFFIX}`;
  await store.put(path, bytes);
  if (!(await isStored(store, path))) {
    return failed('The copy could not be stored.');
  }

  return { ok: true, path, bytes: bytes.length, expiresAtMs: nowMs + COPY_TTL_MS, held: [...held, ...heldBySize(tooBig)] };
}

export async function copyOut(ask: CopyAsk, place: Place = LEGACY_PLACE): Promise<CopyResult> {
  const { run, store, orgId, projectId, nowMs } = ask;
  try {
    const small = ask.delta ? await deltaOut({ ...ask, delta: ask.delta }, place) : null;
    if (small) {
      return small;
    }

    const built = (await run(buildScript(ask.adding ?? Adding.Loose, place))).trim();
    const bytes = Number(built.split('\n').at(-1));
    if (!Number.isFinite(bytes) || bytes <= 0) {
      return failed('The copy could not be built in the machine.');
    }
    if (bytes > COPY_MAX_BYTES) {
      return failed(`The copy would be ${Math.round(bytes / 1_000_000)} MB, over the ${COPY_MAX_BYTES / 1_000_000} MB limit.`, true);
    }

    const archive = Buffer.from(await readBase64(run, pathsOf(place).copyArchive), 'base64');
    await run(`rm -f ${pathsOf(place).copyArchive}`);
    const path = `${orgId}/${projectId}/${nowMs}${TREE_SUFFIX}`;
    await store.put(path, archive);
    if (!(await isStored(store, path))) {
      return failed('The copy could not be stored.');
    }

    return { ok: true, path, bytes: archive.length, expiresAtMs: nowMs + COPY_TTL_MS, held: heldOf(built) };
  } catch {
    return failed('The copy could not be made.');
  }
}

export function memoryCopies(nowMs: () => number = Date.now): CopyStore & { held: Map<string, Uint8Array>; madeAt: Map<string, number> } {
  const held = new Map<string, Uint8Array>();
  const madeAt = new Map<string, number>();

  return {
    held,
    madeAt,
    put: async (path, bytes) => void (held.set(path, bytes), madeAt.set(path, nowMs())),
    link: async (path) => `https://memory.invalid/${path}`,
    remove: async (path) => void (held.delete(path), madeAt.delete(path)),
    list: async (prefix) => [...held.keys()].filter((path) => path.startsWith(prefix)).map((path) => ({ path, updatedAtMs: madeAt.get(path) ?? 0 })),
    read: async (path) => {
      const bytes = held.get(path);
      if (!bytes) {
        throw new Error('copy not found');
      }

      return bytes;
    }
  };
}

export function supabaseCopies(supabase: SupabaseClient): CopyStore {
  const bucket = () => supabase.storage.from(COPY_BUCKET);

  return {
    put: async (path, bytes, write = Write.New) => {
      const { error } = await bucket().upload(path, bytes, { contentType: 'application/gzip', upsert: write === Write.Replace });
      if (error) {
        throw new Error('copy not stored');
      }
    },
    link: async (path) => {
      const { data, error } = await bucket().createSignedUrl(path, LINK_TTL_S);
      if (error || !data) {
        throw new Error('copy link not made');
      }

      return data.signedUrl;
    },
    remove: async (path) => void (await bucket().remove([path])),
    list: async (prefix) => {
      const folder = prefix.slice(0, prefix.lastIndexOf('/'));
      const { data, error } = await bucket().list(folder, { search: prefix.slice(prefix.lastIndexOf('/') + 1) });
      if (error) {
        throw new Error('copies not listed');
      }

      return (data ?? []).map((entry) => ({ path: `${folder}/${entry.name}`, updatedAtMs: Date.parse(entry.updated_at ?? entry.created_at ?? '') || 0 }));
    },
    read: async (path) => {
      const { data, error } = await bucket().download(path);
      if (error || !data) {
        throw new Error('copy not read');
      }

      return new Uint8Array(await data.arrayBuffer());
    }
  };
}
