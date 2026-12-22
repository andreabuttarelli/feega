import { describe, expect, it } from 'vitest';
import { LEGAL_DOCS, isLegalSlug } from '.';
import { match } from '../../../params/legal';

describe('legal pages', () => {
  it.each(Object.keys(LEGAL_DOCS))('/%s resolves to a document with its own heading', (slug) => {
    expect(match(slug)).toBe(true);
    expect(LEGAL_DOCS[slug as keyof typeof LEGAL_DOCS].html).toMatch(/^<h1>/);
  });

  it('an unknown path stays a 404', () => {
    expect(isLegalSlug('pricing')).toBe(false);
    expect(isLegalSlug('toString')).toBe(false);
  });

  it('never links to the Framer CDN', () => {
    for (const doc of Object.values(LEGAL_DOCS)) {
      expect(doc.html).not.toContain('framerusercontent.com');
    }
  });

  it('the privacy policy covers the Claude connector: data, use, storage, sharing, retention, contact', () => {
    const { html } = LEGAL_DOCS.privacy;

    for (const topic of ['Claude connector', 'OAuth', 'GitHub', 'not stored', '30 days', 'support@feega.app']) {
      expect(html, topic).toContain(topic);
    }
  });

  it('the privacy policy covers the editor telemetry: fields, what is never collected, purpose, basis, storage, opt-out', () => {
    const { html } = LEGAL_DOCS.privacy;

    for (const topic of ['install ID', 'lines added and removed', 'Never collected', 'source code', 'project names', 'git remotes', 'product improvement', 'Art. 6(1)(f)', 'Supabase', 'FEEGA_TELEMETRY=0', 'DO_NOT_TRACK=1', 'feegaInspect.telemetry']) {
      expect(html, topic).toContain(topic);
    }
  });

  it('the privacy policy says the editor sends anonymous usage statistics', () => {
    expect(LEGAL_DOCS.privacy.html).toContain('anonymous usage statistics');
  });
});
