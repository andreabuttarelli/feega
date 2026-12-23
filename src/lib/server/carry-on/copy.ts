import { gzipSync } from 'node:zlib';
import { parseCarryRef } from '../../../../packages/carry-on/src/ref';
import { holdBack, type Held } from '../../../../packages/carry-on/src/secrets';
import type { SnapshotBody } from '../../../../packages/carry-on/src/wire';
import { COPY_MAX_BYTES, Write, type CopyStore, type Delta } from '../cloud-sandbox/copy';
import type { Change } from '../cloud-sandbox/save-out';
import { CarryRefusal } from './save';

export type CarryCopyAsk = { orgId: string; projectId: string; ref: string; body: SnapshotBody };

export type CarryCopyResult = { ok: true; path: string; bytes: number; held: Held[] } | { ok: false; refusal: CarryRefusal };

const SUFFIX = '.json.gz';
const ID_SEPARATOR = '-';

export function carryCopyPath({ orgId, projectId, ref }: Pick<CarryCopyAsk, 'orgId' | 'projectId' | 'ref'>): string | null {
  const parsed = parseCarryRef(ref);

  return parsed ? `${orgId}/${projectId}/carry${ID_SEPARATOR}${parsed.person}${ID_SEPARATOR}${parsed.place}${SUFFIX}` : null;
}

function deltaOf(base: string, changes: Change[]): Delta {
  return {
    base,
    files: changes.flatMap((change) => ('deleted' in change ? [] : [{ path: change.path, mode: change.mode, base64: change.base64 }])),
    deleted: changes.flatMap((change) => ('deleted' in change ? [change.path] : []))
  };
}

export async function saveCarryCopy(store: CopyStore, ask: CarryCopyAsk): Promise<CarryCopyResult> {
  const path = carryCopyPath(ask);
  if (!path) {
    return { ok: false, refusal: CarryRefusal.Failed };
  }

  const { sent, held } = holdBack(ask.body.files as Change[]);
  const bytes = gzipSync(JSON.stringify(deltaOf(ask.body.base, sent)));
  if (bytes.length > COPY_MAX_BYTES) {
    return { ok: false, refusal: CarryRefusal.TooBig };
  }

  try {
    await store.put(path, bytes, Write.Replace);

    return { ok: true, path, bytes: bytes.length, held };
  } catch {
    return { ok: false, refusal: CarryRefusal.Failed };
  }
}
