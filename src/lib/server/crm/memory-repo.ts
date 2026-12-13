import type { Contact, ContactDraft, CrmEvent } from '$lib/crm/types';
import type { EmailTemplate, EmailTemplateDraft } from '$lib/crm/email-templates';
import { InfluencerStage, type Influencer, type InfluencerDraft, type InfluencerEvent } from '$lib/crm/influencers';
import { Stage } from '$lib/crm/stages';
import type { CrmRepository } from './port';

export type MemoryRepo = CrmRepository & { contacts: Contact[]; events: CrmEvent[]; influencers: Influencer[]; influencerEvents: InfluencerEvent[]; templates: EmailTemplate[] };

const ORG = 'org-1';

export function memoryRepo(seed: { contacts?: Contact[]; events?: CrmEvent[]; influencers?: Influencer[]; influencerEvents?: InfluencerEvent[]; templates?: EmailTemplate[] } = {}): MemoryRepo {
  const contacts = [...(seed.contacts ?? [])];
  const events = [...(seed.events ?? [])];
  const influencers = [...(seed.influencers ?? [])];
  const influencerEvents = [...(seed.influencerEvents ?? [])];
  const templates = [...(seed.templates ?? [])];
  let serial = 0;
  const nextId = (prefix: string) => `${prefix}-${++serial}`;

  const create = (draft: ContactDraft): Contact => {
    const now = new Date().toISOString();

    return { ...draft, id: nextId('c'), stage: draft.stage ?? Stage.Lead, createdAt: now, updatedAt: now, lastContactedAt: null };
  };

  const createInfluencer = (draft: InfluencerDraft): Influencer => {
    const now = new Date().toISOString();

    return { ...draft, id: nextId('i'), stage: draft.stage ?? InfluencerStage.ToContact, createdAt: now, updatedAt: now, lastContactedAt: null };
  };

  return {
    contacts,
    events,
    influencers,
    influencerEvents,
    templates,
    orgIdOf: async () => ORG,
    listContacts: async () => [...contacts],
    getContact: async (_org, id) => contacts.find((contact) => contact.id === id) ?? null,
    insertContacts: async (_org, drafts) => {
      const created = drafts.map(create);
      contacts.push(...created);

      return created;
    },
    updateContact: async (_org, id, patch) => {
      const index = contacts.findIndex((contact) => contact.id === id);
      if (index < 0) {
        return null;
      }
      contacts[index] = { ...contacts[index], ...patch, updatedAt: new Date().toISOString() };

      return contacts[index];
    },
    listEvents: async (_org, contactId) => events.filter((event) => !contactId || event.contactId === contactId),
    addEvent: async (_org, event) => {
      events.push({ ...event, id: nextId('e') });
    },
    listInfluencers: async () => [...influencers],
    getInfluencer: async (_org, id) => influencers.find((row) => row.id === id) ?? null,
    insertInfluencers: async (_org, drafts) => {
      const created = drafts.map(createInfluencer);
      influencers.push(...created);

      return created;
    },
    updateInfluencer: async (_org, id, patch) => {
      const index = influencers.findIndex((row) => row.id === id);
      if (index < 0) {
        return null;
      }
      influencers[index] = { ...influencers[index], ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)), updatedAt: new Date().toISOString() };

      return influencers[index];
    },
    listInfluencerEvents: async (_org, influencerId) => influencerEvents.filter((event) => event.influencerId === influencerId),
    addInfluencerEvent: async (_org, event) => {
      influencerEvents.push({ ...event, id: nextId('ie') });
    },
    listTemplates: async () => [...templates],
    getTemplate: async (_org, id) => templates.find((row) => row.id === id) ?? null,
    insertTemplates: async (_org, drafts) => {
      const now = new Date().toISOString();
      const created = drafts.map((draft): EmailTemplate => ({ ...draft, id: nextId('t'), createdAt: now, updatedAt: now }));
      templates.push(...created);

      return created;
    },
    updateTemplate: async (_org, id, draft) => {
      const index = templates.findIndex((row) => row.id === id);
      if (index < 0) {
        return null;
      }
      templates[index] = { ...templates[index], ...draft, updatedAt: new Date().toISOString() };

      return templates[index];
    },
    deleteTemplate: async (_org, id) => {
      const index = templates.findIndex((row) => row.id === id);
      if (index >= 0) {
        templates.splice(index, 1);
      }

      return index >= 0;
    }
  };
}
