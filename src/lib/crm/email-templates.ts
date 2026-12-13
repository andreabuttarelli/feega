import { platformLabel, Platform, type Influencer } from './influencers';

export enum TemplateAudience {
  Influencer = 'influencer',
  Lead = 'lead'
}

export type EmailTemplateDraft = { name: string; audience: TemplateAudience; subject: string; body: string };

export type EmailTemplate = EmailTemplateDraft & { id: string; createdAt: string; updatedAt: string };

export type TemplateVariables = { name: string; format: string; channel: string };

type Failure = { ok: false; error: string };

const FORMATS: Record<Platform, string> = {
  [Platform.Youtube]: 'video',
  [Platform.Newsletter]: 'newsletter mention',
  [Platform.Podcast]: 'podcast ad',
  [Platform.X]: 'post',
  [Platform.Linkedin]: 'post',
  [Platform.Tiktok]: 'video',
  [Platform.Instagram]: 'post',
  [Platform.Marketplace]: 'listing'
};

const PLACEHOLDERS: readonly (keyof TemplateVariables)[] = ['name', 'format', 'channel'];

const substitute = (text: string, variables: TemplateVariables) => PLACEHOLDERS.reduce((result, key) => result.split(`{${key}}`).join(variables[key]), text);

export const renderTemplate = (template: Pick<EmailTemplateDraft, 'subject' | 'body'>, variables: TemplateVariables) => ({
  subject: substitute(template.subject, variables),
  body: substitute(template.body, variables)
});

export const variablesOf = (row: Pick<Influencer, 'name' | 'platform'>): TemplateVariables => ({ name: row.name, channel: platformLabel(row.platform), format: FORMATS[row.platform] });

const INTRO = `I'm Andrea, and I'm building Feega on my own: an open-source visual editor for web developers. You click an element in your running app, edit it like in Figma, and the change is written straight to your code. It's free to use and just launched.

Before this I built Teta, an app builder for Flutter apps used by almost 500,000 people.`;

const SIGNATURE = `Thanks,
Andrea
https://www.feega.app · https://github.com/andreabuttarelli/feega`;

export const DEFAULT_TEMPLATES: readonly EmailTemplateDraft[] = [
  {
    name: 'Ask price',
    audience: TemplateAudience.Influencer,
    subject: 'Sponsorship for Feega?',
    body: `Hi {name},\n\n${INTRO}\n\nI think Feega fits your audience. What would a sponsored {format} cost, and would you be interested?\n\n${SIGNATURE}`
  },
  {
    name: 'Book at listed price',
    audience: TemplateAudience.Influencer,
    subject: 'Booking a {format} for Feega',
    body: `Hi {name},\n\n${INTRO}\n\nI saw your rate for a sponsored {format}. I'd like to book one in the next weeks. What dates are open, and what do you need from me?\n\n${SIGNATURE}`
  },
  {
    name: 'Follow-up',
    audience: TemplateAudience.Influencer,
    subject: 'Re: Sponsorship for Feega?',
    body: `Hi {name},\n\nJust checking you saw my note about a sponsored {format} for Feega. Happy to answer anything, the repo is here: https://github.com/andreabuttarelli/feega\n\nThanks,\nAndrea`
  }
];

const text = (form: URLSearchParams, name: string) => form.get(name)?.trim() ?? '';

export function parseTemplateForm(form: URLSearchParams): { ok: true; draft: EmailTemplateDraft } | Failure {
  const audience = text(form, 'audience');
  const name = text(form, 'name');
  const subject = text(form, 'subject');
  const body = text(form, 'body');

  if (!name) {
    return { ok: false, error: 'Name is required.' };
  }
  if (!Object.values<string>(TemplateAudience).includes(audience)) {
    return { ok: false, error: 'Unknown audience.' };
  }
  if (!subject) {
    return { ok: false, error: 'Subject is required.' };
  }
  if (!body) {
    return { ok: false, error: 'Body is required.' };
  }

  return { ok: true, draft: { name, audience: audience as TemplateAudience, subject, body } };
}
