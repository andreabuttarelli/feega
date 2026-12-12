import { Stage } from './stages';
import { EventKind, type Contact, type CrmEvent } from './types';

export const contact = (overrides: Partial<Contact> = {}): Contact => ({
  id: 'c1',
  name: 'Fake Person',
  company: null,
  role: null,
  email: null,
  website: null,
  sourceUrl: null,
  profileUrl: null,
  country: null,
  tags: [],
  stage: Stage.Lead,
  nextAction: null,
  nextActionAt: null,
  score: null,
  notes: '',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  lastContactedAt: null,
  ...overrides
});

export const event = (overrides: Partial<CrmEvent> = {}): CrmEvent => ({ id: 'e1', contactId: 'c1', kind: EventKind.Note, body: '', at: '2026-12-02T10:00:00Z', ...overrides });
