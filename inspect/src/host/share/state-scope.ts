import { ToHost, ToView } from '../../messages';

export enum Scope {
  Host = 'host',
  Client = 'client',
  Live = 'live'
}

const VIEW_SCOPES: Partial<Record<string, Scope>> = {
  [ToView.Peers]: Scope.Live,
  [ToView.AgentPresence]: Scope.Live
};

const CLIENT_SENDS: Partial<Record<string, Scope>> = {
  [ToHost.Selected]: Scope.Client,
  [ToHost.Cursor]: Scope.Client,
  [ToHost.View]: Scope.Client
};

export const scopeOfView = (kind: string): Scope => VIEW_SCOPES[kind] ?? Scope.Host;

export const scopeOfSend = (kind: string): Scope => CLIENT_SENDS[kind] ?? Scope.Host;
