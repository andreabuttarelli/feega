import { isHostPublicKey } from '../../../packages/share-protocol/src/host-proof';

export const HOST_KEY_PARAM = 'hk';

const STORAGE_KEY = 'feega-host-key';

type Keep = { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void };

export function hostKeyOf(hash: string, keep: Keep): string | null {
  const given = new URLSearchParams(hash.replace(/^#/, '')).get(HOST_KEY_PARAM);
  if (isHostPublicKey(given)) {
    keep.setItem(STORAGE_KEY, given);

    return given;
  }

  const kept = keep.getItem(STORAGE_KEY);

  return isHostPublicKey(kept) ? kept : null;
}

export const hostIdOf = (host: string): string => host.split('.')[0];
