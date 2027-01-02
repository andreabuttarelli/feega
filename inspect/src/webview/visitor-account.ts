import type { AccountState, ToView, ViewMessage } from '../messages';
import { VisitorKind } from '../messages';
import { roleLabel } from './share-view';

export type AccountView = { state: AccountState; email?: string; userId?: string; visitor?: Extract<ViewMessage, { kind: ToView.Account }>['visitor'] };

export enum AccountVia {
  Host = 'host',
  Web = 'web'
}

export type AccountRoute = { via: AccountVia.Host } | { via: AccountVia.Web; url: string };

export const accountRouteOf = (account: AccountView): AccountRoute => (account.visitor ? { via: AccountVia.Web, url: account.visitor.url } : { via: AccountVia.Host });

export const roleOfAccount = (account: AccountView): string | null => (account.visitor ? roleLabel(account.visitor.role) : null);

export const isViewOnly = (account: AccountView): boolean => account.visitor?.role === 'viewer';

export const canShare = (account: AccountView): boolean => !isViewOnly(account);

export const isGuestAccount = (account: AccountView): boolean => account.visitor?.kind === VisitorKind.Guest;

export enum CommentsAccess {
  Host = 'host',
  Visitor = 'visitor',
  Guest = 'guest'
}

export const commentsAccessOf = (account: AccountView): CommentsAccess => {
  if (!account.visitor) {
    return CommentsAccess.Host;
  }

  return isGuestAccount(account) ? CommentsAccess.Guest : CommentsAccess.Visitor;
};

export const commentsOn = ({ shareAvailable, sessionShared }: { shareAvailable: boolean; sessionShared: boolean }): boolean => shareAvailable || sessionShared;
