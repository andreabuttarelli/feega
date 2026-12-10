import { describe, expect, it } from 'vitest';
import { AVATAR_URL_MAX_CHARS, avatarOf, avatarUrlOf, displayNameOf, fullNameOf } from './identity';

const person = { firstName: null, lastName: null, name: null, email: 'ada.l@example.com' };

describe('displayNameOf', () => {
  it('joins first and last name', () => {
    expect(displayNameOf({ ...person, firstName: 'Ada', lastName: 'Lovelace', name: 'Provider Name' })).toBe('Ada Lovelace');
  });

  it('uses a lone first or last name', () => {
    expect(displayNameOf({ ...person, firstName: 'Ada' })).toBe('Ada');
    expect(displayNameOf({ ...person, lastName: 'Lovelace' })).toBe('Lovelace');
  });

  it('falls back to the provider name, then the email local part', () => {
    expect(displayNameOf({ ...person, name: ' Augusta ' })).toBe('Augusta');
    expect(displayNameOf(person)).toBe('ada.l');
  });

  it('ignores blank names', () => {
    expect(displayNameOf({ ...person, firstName: '  ', lastName: '', name: '  ' })).toBe('ada.l');
  });
});

describe('fullNameOf', () => {
  it('is null when no name was ever given', () => {
    expect(fullNameOf(person)).toBeNull();
  });
});

describe('avatarUrlOf', () => {
  it('keeps an https url', () => {
    expect(avatarUrlOf('https://lh3.googleusercontent.com/a/x=s96')).toBe('https://lh3.googleusercontent.com/a/x=s96');
  });

  it('refuses http, data, javascript and relative urls', () => {
    for (const value of ['http://a.com/x.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', '/x.png', 'x']) {
      expect(avatarUrlOf(value)).toBeNull();
    }
  });

  it('refuses non strings and urls over the cap', () => {
    expect(avatarUrlOf(null)).toBeNull();
    expect(avatarUrlOf(42)).toBeNull();
    expect(avatarUrlOf(`https://a.com/${'x'.repeat(AVATAR_URL_MAX_CHARS)}`)).toBeNull();
  });
});

describe('avatarOf', () => {
  it('prefers the uploaded picture over the provider one', () => {
    expect(avatarOf({ uploadedUrl: 'https://s.co/up.webp', providerUrl: 'https://g.co/p.png' })).toBe('https://s.co/up.webp');
  });

  it('falls back to the provider picture, then to nothing', () => {
    expect(avatarOf({ uploadedUrl: null, providerUrl: 'https://g.co/p.png' })).toBe('https://g.co/p.png');
    expect(avatarOf({ uploadedUrl: null, providerUrl: null })).toBeNull();
  });
});
