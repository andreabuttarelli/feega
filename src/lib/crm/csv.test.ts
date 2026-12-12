import { describe, expect, it } from 'vitest';
import { contactsFromCsv, parseCsv } from './csv';

const HEADER = 'name,website,country,size_estimate,stack_evidence,public_repo,repo_notes,contact_channel,contact_type,why_feega_fits,fit_1_5';

describe('parseCsv', () => {
  it('reads quoted fields with commas, doubled quotes and line breaks', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n"two\nlines",z\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['two\nlines', 'z']
    ]);
  });

  it('handles windows line endings and a missing final newline', () => {
    expect(parseCsv('a,b\r\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2']
    ]);
  });
});

describe('contactsFromCsv', () => {
  it('maps the leads columns onto a contact', () => {
    const row = 'Acme Studio,https://acme.test,IT,11-50,Next.js,https://github.com/acme/site,"uses Astro, MDX",hi@acme.test,agency,ships client sites,4';
    const { drafts, skipped } = contactsFromCsv(`${HEADER}\n${row}\n`);

    expect(skipped).toBe(0);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ name: 'Acme Studio', company: 'Acme Studio', website: 'https://acme.test', country: 'IT', email: 'hi@acme.test', score: 4, tags: ['agency'] });
    expect(drafts[0].notes).toContain('ships client sites');
    expect(drafts[0].notes).toContain('stack_evidence: Next.js');
    expect(drafts[0].notes).toContain('size_estimate: 11-50');
  });

  it('keeps a contact channel that is not an email out of the email field', () => {
    const { drafts } = contactsFromCsv(`${HEADER}\nAcme,,,,,,,twitter @acme,agency,,\n`);

    expect(drafts[0].email).toBeNull();
    expect(drafts[0].notes).toContain('contact_channel: twitter @acme');
  });

  it('drops a score outside 1 to 5 and skips rows with no name', () => {
    const { drafts, skipped } = contactsFromCsv(`${HEADER}\nAcme,,,,,,,,,,9\n,,,,,,,,,,3\n`);

    expect(drafts).toHaveLength(1);
    expect(drafts[0].score).toBeNull();
    expect(skipped).toBe(1);
  });

  it('accepts the crm export names too', () => {
    const { drafts } = contactsFromCsv('name,company,role,email,tags,score\nAna,Solo,CTO,ana@solo.dev,"a;b",3\n');

    expect(drafts[0]).toMatchObject({ name: 'Ana', company: 'Solo', role: 'CTO', email: 'ana@solo.dev', tags: ['a', 'b'], score: 3 });
  });

  describe('the intent leads columns', () => {
    const INTENT = 'id,name_handle,company,website,role,country,source_type,post_date,source_url,pain_quote,contact_route,contact_type,fit_1_5,fit_reason,language,email_first_line,email_subject,flags';

    it('maps handle, pain quote, route, flags and the first email', () => {
      const row = '1,@fakehandle,Fake Agency,https://fake.test,Founder,IT,post,2026-12-01,https://x.test/post/1,"hates rebuilding the site, again",hi@fake.test,agency,5,shows the pain,en,Saw your post,Your site rebuild,"hot,italy"';

      const { drafts } = contactsFromCsv(`${INTENT}\n${row}\n`);

      expect(drafts[0]).toMatchObject({
        name: '@fakehandle',
        company: 'Fake Agency',
        website: 'https://fake.test',
        role: 'Founder',
        country: 'IT',
        sourceUrl: 'https://x.test/post/1',
        email: 'hi@fake.test',
        profileUrl: null,
        score: 5,
        tags: ['agency', 'hot', 'italy'],
        nextAction: 'Send first email'
      });
      expect(drafts[0].notes).toContain('hates rebuilding the site, again');
      expect(drafts[0].notes).toContain('email_subject: Your site rebuild');
      expect(drafts[0].notes).not.toContain('id: 1');
    });

    it('keeps a route that is not an email as the profile url', () => {
      const { drafts } = contactsFromCsv(`${INTENT}\n1,@fakehandle,,,,,,,,,https://x.test/fakehandle,,,,,,,\n`);

      expect(drafts[0]).toMatchObject({ email: null, profileUrl: 'https://x.test/fakehandle', nextAction: null });
    });

    it('starts every row on the given day unless it brings its own', () => {
      const { drafts } = contactsFromCsv('name,next_action_at\nA,\nB,2026-12-20\n', '2026-12-15');

      expect(drafts.map((draft) => draft.nextActionAt)).toEqual(['2026-12-15', '2026-12-20']);
    });
  });
});
