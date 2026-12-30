import type { StartedSession } from '../../inspect/src/host/cloud-api';
import type { ShareApi } from '../../inspect/src/host/share/share-host';

export type AttachedShare = { sid: string; hostToken: string; url: string; expiresAt: string; project?: string };

type Attached = AttachedShare | (() => AttachedShare);

const HOST_NAME = 'Feega Cloud';

const sessionOf = ({ sid, hostToken, url, expiresAt }: AttachedShare): StartedSession => ({ id: sid, url, hostToken, expiresAt });

export const shareApiOf = <Api extends ShareApi>(attached: AttachedShare | null, real: Api): Api => (attached ? { ...real, ...attachedShareApi(attached) } : real);

export function swappableShare(initial: AttachedShare | null) {
  let current = initial;

  return {
    api: <Api extends ShareApi>(real: Api): Api => (current ? { ...real, ...attachedShareApi(() => current as AttachedShare) } : real),
    swap: (next: AttachedShare): boolean => {
      if (!current) {
        return false;
      }

      current = next;

      return true;
    }
  };
}

export function attachedShareApi(attached: Attached): ShareApi {
  const now = () => (typeof attached === 'function' ? attached() : attached);

  return {
    startSession: async () => sessionOf(now()),
    heartbeat: async () => ({ ok: true }),
    closeSession: async () => ({ snapshotUploadUrl: '' }),
    setMember: async () => undefined,
    cloudPlan: async () => ({ state: 'sandbox', editors: 0, seats: 0, shareLink: true, shareOrg: true }),
    profileName: async () => HOST_NAME
  };
}
