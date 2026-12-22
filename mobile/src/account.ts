import type { Api } from './transport/relay';

export enum Reach {
  Ok = 'ok',
  SignedOut = 'signed-out',
  NoOrganization = 'no-organization',
  Offline = 'offline',
  Unreachable = 'unreachable',
  ServerError = 'server-error'
}

export type Account = { name: string; email: string; org: string; orgId: string; role: string };

export type AccountReach = { reach: Reach.Ok; account: Account } | { reach: Exclude<Reach, Reach.Ok> };

const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;

export const accountOf = (body: any): Account => {
  const { shell } = body.data;

  return { name: shell.profile.name ?? shell.profile.email, email: shell.profile.email, org: shell.org.name, orgId: shell.org.id, role: shell.org.role };
};

export const deviceOnline = (): boolean => globalThis.navigator?.onLine !== false;

export async function fetchAccount(api: Api, online: () => boolean = deviceOnline): Promise<AccountReach> {
  try {
    const reply = await api.send(`${api.base}/api/v1/me/bootstrap`, { method: 'GET', headers: { authorization: `Bearer ${api.token}` } });
    if (reply.status === HTTP_UNAUTHORIZED) {
      return { reach: Reach.SignedOut };
    }

    if (reply.status === HTTP_NOT_FOUND) {
      return { reach: Reach.NoOrganization };
    }

    if (!reply.ok) {
      return { reach: Reach.ServerError };
    }

    return { reach: Reach.Ok, account: accountOf(await reply.json()) };
  } catch {
    return { reach: online() ? Reach.Unreachable : Reach.Offline };
  }
}

export enum Deletion {
  Deleted = 'deleted',
  SignInAgain = 'sign-in-again',
  NeedsNewOwner = 'needs-new-owner',
  Failed = 'failed'
}

const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
const CONFIRM_WORD = 'DELETE';

export async function deleteMyAccount(api: Api, appleCode: string | null = null): Promise<Deletion> {
  try {
    const body = appleCode ? { confirm: CONFIRM_WORD, appleCode } : { confirm: CONFIRM_WORD };
    const reply = await api.send(`${api.base}/api/v1/me/account`, { method: 'DELETE', headers: { authorization: `Bearer ${api.token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (reply.ok) {
      return Deletion.Deleted;
    }

    if (reply.status === HTTP_FORBIDDEN) {
      return Deletion.SignInAgain;
    }

    return reply.status === HTTP_CONFLICT ? Deletion.NeedsNewOwner : Deletion.Failed;
  } catch {
    return Deletion.Failed;
  }
}
