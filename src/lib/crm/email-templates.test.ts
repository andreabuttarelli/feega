import { describe, expect, it } from 'vitest';
import { Platform } from './influencers';
import { influencer } from './fixtures';
import { DEFAULT_TEMPLATES, TemplateAudience, parseTemplateForm, renderTemplate, variablesOf } from './email-templates';

const form = (entries: Record<string, string>) => new URLSearchParams(entries);

describe('renderTemplate', () => {
  it('replaces every placeholder with plain substitution', () => {
    const rendered = renderTemplate({ subject: 'A {format} for {name}', body: 'Hi {name}, on {channel}. {name}!' }, { name: 'Ana', format: 'video', channel: 'YouTube' });

    expect(rendered).toEqual({ subject: 'A video for Ana', body: 'Hi Ana, on YouTube. Ana!' });
  });

  it('leaves unknown placeholders and dollar signs alone', () => {
    expect(renderTemplate({ subject: '{other}', body: '{name} $& $1' }, { name: 'A$&B', format: '', channel: '' })).toEqual({ subject: '{other}', body: 'A$&B $& $1' });
  });
});

describe('variablesOf', () => {
  it('names the creator, the channel and the format of its platform', () => {
    expect(variablesOf(influencer({ name: 'Ana', platform: Platform.Podcast }))).toEqual({ name: 'Ana', channel: 'Podcast', format: 'podcast ad' });
    expect(variablesOf(influencer({ platform: Platform.Newsletter })).format).toBe('newsletter mention');
  });
});

describe('DEFAULT_TEMPLATES', () => {
  it('holds the three starting emails for influencers', () => {
    expect(DEFAULT_TEMPLATES.map((template) => template.name)).toEqual(['Ask price', 'Book at listed price', 'Follow-up']);
    expect(DEFAULT_TEMPLATES.every((template) => template.audience === TemplateAudience.Influencer)).toBe(true);
    expect(DEFAULT_TEMPLATES[0]).toMatchObject({ subject: 'Sponsorship for Feega?' });
    expect(DEFAULT_TEMPLATES[0].body).toContain('What would a sponsored {format} cost');
    expect(DEFAULT_TEMPLATES[1].subject).toBe('Booking a {format} for Feega');
    expect(DEFAULT_TEMPLATES[2].subject).toBe('Re: Sponsorship for Feega?');
  });
});

describe('parseTemplateForm', () => {
  it('reads a template', () => {
    expect(parseTemplateForm(form({ name: ' Hi ', audience: 'lead', subject: 'S', body: 'B' }))).toEqual({ ok: true, draft: { name: 'Hi', audience: TemplateAudience.Lead, subject: 'S', body: 'B' } });
  });

  it('refuses a missing name, subject or body and an unknown audience', () => {
    const ok = { name: 'n', audience: 'lead', subject: 's', body: 'b' };

    expect(parseTemplateForm(form({ ...ok, name: '' }))).toEqual({ ok: false, error: 'Name is required.' });
    expect(parseTemplateForm(form({ ...ok, audience: 'x' }))).toEqual({ ok: false, error: 'Unknown audience.' });
    expect(parseTemplateForm(form({ ...ok, subject: '' }))).toEqual({ ok: false, error: 'Subject is required.' });
    expect(parseTemplateForm(form({ ...ok, body: ' ' }))).toEqual({ ok: false, error: 'Body is required.' });
  });
});
