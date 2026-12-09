import type { Field } from '@feega/site-text/fields';
import type { I18n } from '@feega/site-text/i18n-fields';
import type { Changes, Seo } from '@feega/site-text/seo/index';
import type { TextRole } from '@feega/site-overlay/page-texts';
import type { CollectionsPort } from './collections/port';

export enum Preview {
  Live = 'live',
  Unavailable = 'unavailable'
}

export type Loaded = { fields: Field[]; preview: Preview; roles?: TextRole[]; i18n?: I18n | null; seo?: Seo | null };

export type Sent = { ok: true; sha: string } | { ok: false; error: string };

export type Unsubscribe = () => void;

export type Saved = { route: string; original: string; text: string; by: string; at: string; status: string };

export type Scheduled = { id: string; status: 'scheduled' | 'running' | 'published' | 'failed' | 'cancelled'; runAt: string; by: string; error: string | null; changes: number };

export type Done = { ok: true } | { ok: false; error: string };

export enum Decision {
  Approve = 'approve',
  Reject = 'reject'
}

export type ViewItem = { id: string; title: string; description: string; problem?: string };

export type ViewRows = { title: string; rows: Record<string, string | number | boolean | null>[]; total: number; error?: string };

export interface SitePort {
  pages(): Promise<string[]>;
  fields(route: string): Promise<Loaded>;
  openPage(route: string): void;
  setCookie?(name: string, value: string): void;
  draft(id: string, text: string): void;
  reset(id: string): void;
  rebase(id: string, text: string): void;
  focus(id: string): void;
  onPick(handler: (id: string) => void): Unsubscribe;
  onEdit?(handler: (id: string, text: string) => void): Unsubscribe;
  onPage(handler: (route: string) => void): Unsubscribe;
  drafts(): Promise<Saved[]>;
  saveDraft(route: string, original: string, text: string): Promise<Done>;
  saveSeo(route: string, changes: Changes): Promise<Done>;
  publish(routes?: string[]): Promise<Sent>;
  reviewer(): Promise<boolean>;
  review(decision: Decision): Promise<Done>;
  schedule(runAt: string): Promise<Done>;
  schedules(): Promise<Scheduled[]>;
  changeSchedule(id: string, runAt?: string): Promise<Done>;
  views(): Promise<ViewItem[]>;
  readView(id: string): Promise<ViewRows>;
  collections?: CollectionsPort;
  previewBase?: string;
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

export type Pending = { count: number; sending: boolean };
