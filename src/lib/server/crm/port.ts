import type { Influencer, InfluencerDraft, InfluencerEvent, InfluencerPatch, NewInfluencerEvent } from '$lib/crm/influencers';
import type { EmailTemplate, EmailTemplateDraft } from '$lib/crm/email-templates';
import type { Contact, ContactDraft, ContactPatch, CrmEvent, NewEvent } from '$lib/crm/types';

export type CrmRepository = {
  orgIdOf: (userId: string) => Promise<string>;
  listContacts: (orgId: string) => Promise<Contact[]>;
  getContact: (orgId: string, id: string) => Promise<Contact | null>;
  insertContacts: (orgId: string, drafts: readonly ContactDraft[]) => Promise<Contact[]>;
  updateContact: (orgId: string, id: string, patch: ContactPatch) => Promise<Contact | null>;
  listEvents: (orgId: string, contactId?: string) => Promise<CrmEvent[]>;
  addEvent: (orgId: string, event: NewEvent) => Promise<void>;
  listInfluencers: (orgId: string) => Promise<Influencer[]>;
  getInfluencer: (orgId: string, id: string) => Promise<Influencer | null>;
  insertInfluencers: (orgId: string, drafts: readonly InfluencerDraft[]) => Promise<Influencer[]>;
  updateInfluencer: (orgId: string, id: string, patch: InfluencerPatch) => Promise<Influencer | null>;
  listInfluencerEvents: (orgId: string, influencerId: string) => Promise<InfluencerEvent[]>;
  addInfluencerEvent: (orgId: string, event: NewInfluencerEvent) => Promise<void>;
  listTemplates: (orgId: string) => Promise<EmailTemplate[]>;
  getTemplate: (orgId: string, id: string) => Promise<EmailTemplate | null>;
  insertTemplates: (orgId: string, drafts: readonly EmailTemplateDraft[]) => Promise<EmailTemplate[]>;
  updateTemplate: (orgId: string, id: string, draft: EmailTemplateDraft) => Promise<EmailTemplate | null>;
  deleteTemplate: (orgId: string, id: string) => Promise<boolean>;
};
