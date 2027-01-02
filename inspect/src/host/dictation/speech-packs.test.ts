import { describe, expect, it } from 'vitest';
import {
  LANGUAGE_ALIASES,
  SPEECH_PACKS,
  appleLocaleOf,
  normalizeLanguage,
  packFor,
  packTitle,
  packsFor
} from './speech-packs';

const HEX_64 = /^[0-9a-f]{64}$/;

describe('speech packs table', () => {
  it('gives every row a 64-hex sha256, positive bytes and a unique file', () => {
    expect(SPEECH_PACKS.length).toBe(37);
    const files = new Set<string>();
    for (const pack of SPEECH_PACKS) {
      expect(pack.file).toMatch(/\.tzf\.gz$/);
      expect(files.has(pack.file)).toBe(false);
      files.add(pack.file);
      expect(pack.languages.length).toBeGreaterThan(0);
      expect(pack.bytes).toBeGreaterThan(0);
      expect(pack.sha256).toMatch(HEX_64);
    }
  });

  it('omits en.tzf.gz and en-fa.tzf.gz while keeping en-km.tzf.gz and fa.tzf.gz', () => {
    const files = new Set(SPEECH_PACKS.map((pack) => pack.file));
    expect(files.has('en.tzf.gz')).toBe(false);
    expect(files.has('en-fa.tzf.gz')).toBe(false);
    expect(files.has('en-km.tzf.gz')).toBe(true);
    expect(files.has('fa.tzf.gz')).toBe(true);
  });
});

describe('pack choice and aliases', () => {
  it('routes English to en-es-it-pt and keeps en in en-ru-uk and en-km', () => {
    expect(packFor('en')?.file).toBe('en-es-it-pt.tzf.gz');
    expect(packFor('en-US')?.file).toBe('en-es-it-pt.tzf.gz');
    expect(packsFor('en').map((pack) => pack.file)).toEqual([
      'en-es-it-pt.tzf.gz',
      'en-km.tzf.gz',
      'en-ru-uk.tzf.gz'
    ]);
  });

  it('picks the right pack for single and grouped languages', () => {
    expect(packFor('fr-FR')?.file).toBe('fr-de.tzf.gz');
    expect(packFor('de')?.file).toBe('fr-de.tzf.gz');
    expect(packFor('ja')?.file).toBe('ja.tzf.gz');
    expect(packFor('km')?.file).toBe('en-km.tzf.gz');
    expect(packFor('fa')?.file).toBe('fa.tzf.gz');
    expect(packFor('ru')?.file).toBe('en-ru-uk.tzf.gz');
    expect(packFor('zh-CN')?.file).toBe('zh.tzf.gz');
    expect(packFor('ar')?.file).toBe('ar.tzf.gz');
    expect(packFor('bn')?.file).toBe('bn.tzf.gz');
    expect(packFor('gu')?.file).toBe('gu-bn-pa-si-or-as.tzf.gz');
  });

  it('maps detector and locale aliases to their pack codes', () => {
    expect(LANGUAGE_ALIASES.nb).toBe('no');
    expect(LANGUAGE_ALIASES.nn).toBe('no');
    expect(LANGUAGE_ALIASES.ckb).toBe('ku');
    expect(LANGUAGE_ALIASES.kmr).toBe('ku');

    expect(normalizeLanguage('nb-NO')).toBe('no');
    expect(normalizeLanguage('nn')).toBe('no');
    expect(normalizeLanguage('ckb')).toBe('ku');
    expect(normalizeLanguage('kmr')).toBe('ku');
    expect(normalizeLanguage('other')).toBe('');

    expect(packFor('nb-NO')?.file).toBe('nl-sv-no-da-is-af.tzf.gz');
    expect(packFor('nn')?.file).toBe('nl-sv-no-da-is-af.tzf.gz');
    expect(packFor('ckb')?.file).toBe('ku.tzf.gz');
    expect(packFor('kmr')?.file).toBe('ku.tzf.gz');
    expect(packFor('other')).toBeNull();
    expect(packFor('ca')).toBeNull();
  });

  it('names packs in plain words', () => {
    expect(packTitle(packFor('fr')!)).toBe('French and German speech');
    expect(packTitle(packFor('ja')!)).toBe('Japanese speech');
    expect(packTitle(packFor('en')!)).toBe('English, Spanish, Italian and Portuguese speech');
  });

  it('maps detected language codes to BCP-47 locales for Apple speech', () => {
    expect(appleLocaleOf('fr', 'en-US')).toBe('fr-FR');
    expect(appleLocaleOf('de', 'en-US')).toBe('de-DE');
    expect(appleLocaleOf('ja', 'en-US')).toBe('ja-JP');
    expect(appleLocaleOf('ar', 'en-US')).toBe('ar-SA');
    expect(appleLocaleOf('no', 'en-US')).toBe('nb-NO');
    expect(appleLocaleOf('nb', 'en-US')).toBe('nb-NO');
    expect(appleLocaleOf('yue', 'en-US')).toBe('yue-CN');
    expect(appleLocaleOf('en', 'en-GB')).toBe('en-GB');
    expect(appleLocaleOf('fr', 'fr-CA')).toBe('fr-CA');
  });
});
