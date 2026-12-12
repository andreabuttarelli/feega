import type { Stage } from './stages';

export enum EventKind {
  EmailSent = 'email_sent',
  Reply = 'reply',
  Call = 'call',
  Note = 'note',
  StageChange = 'stage_change'
}

export type Contact = {
  id: string;
  name: string;
  company: string | null;
  role: string | null;
  email: string | null;
  website: string | null;
  sourceUrl: string | null;
  profileUrl: string | null;
  country: string | null;
  tags: string[];
  stage: Stage;
  nextAction: string | null;
  nextActionAt: string | null;
  score: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  lastContactedAt: string | null;
};

export type ContactDraft = Pick<Contact, 'name' | 'company' | 'role' | 'email' | 'website' | 'sourceUrl' | 'profileUrl' | 'country' | 'tags' | 'nextAction' | 'nextActionAt' | 'score' | 'notes'> & { stage?: Stage };

export type ContactPatch = Partial<ContactDraft> & { lastContactedAt?: string };

export type CrmEvent = {
  id: string;
  contactId: string;
  kind: EventKind;
  body: string;
  at: string;
};

export type NewEvent = Omit<CrmEvent, 'id'>;
