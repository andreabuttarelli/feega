import type { Edit } from '@feega/site-text/apply';
import type { Field } from '@feega/site-text/fields';

export enum Preview {
  Live = 'live',
  Unavailable = 'unavailable'
}

export type Loaded = { fields: Field[]; preview: Preview };

export type Sent = { ok: true; sha: string } | { ok: false; error: string };

export type Unsubscribe = () => void;

export interface SitePort {
  pages(): Promise<string[]>;
  fields(route: string): Promise<Loaded>;
  openPage(route: string): void;
  draft(id: string, text: string): void;
  reset(id: string): void;
  rebase(id: string, text: string): void;
  focus(id: string): void;
  onPick(handler: (id: string) => void): Unsubscribe;
  onPage(handler: (route: string) => void): Unsubscribe;
  send(edits: Edit[]): Promise<Sent>;
}

export enum Layout {
  Wide = 'wide',
  Narrow = 'narrow'
}

export enum Phase {
  Idle = 'idle',
  Sending = 'sending',
  Sent = 'sent'
}
