import type { Category } from './categories';

export type Toolkit = { slug: string; name: string; description: string; logo: string | null; category: Category; recommended: boolean; connected: boolean };

export type ToolkitFilter = { search: string; category: Category };

export enum ToolkitsFailure {
  NotConfigured = 'not_configured',
  Unavailable = 'unavailable'
}

export class ToolkitsError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly kind: ToolkitsFailure = ToolkitsFailure.Unavailable
  ) {
    super(message);
  }
}

export type ToolkitsPort = {
  list: (orgId: string, filter: ToolkitFilter) => Promise<Toolkit[]>;
  startConnect: (orgId: string, toolkit: string, connectedBy: string, callbackUrl: string) => Promise<{ redirectUrl: string }>;
  disconnect: (orgId: string, toolkit: string) => Promise<void>;
};
