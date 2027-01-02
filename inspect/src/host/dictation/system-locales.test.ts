import { describe, expect, it } from 'vitest';
import { systemLocales } from './system-locales';

const mac = (answer: string) => systemLocales({ platform: 'darwin', read: () => answer, fallback: 'en-US' });

describe('systemLocales', () => {
  it('takes the languages of the Mac, not the one of the process', () => {
    expect(mac('(\n    "it-IT"\n)\n')).toEqual(['it-IT']);
    expect(mac('(\n    "en-IT",\n    "zh-Hans-CN",\n    de\n)\n')).toEqual(['en-IT', 'zh-CN', 'de']);
  });

  it('keeps the language of the process when the Mac does not answer', () => {
    expect(mac('')).toEqual(['en-US']);
    expect(systemLocales({ platform: 'darwin', read: () => { throw new Error('no defaults'); }, fallback: 'fr-FR' })).toEqual(['fr-FR']);
    expect(systemLocales({ platform: 'linux', read: () => '( "it-IT" )', fallback: 'de-DE' })).toEqual(['de-DE']);
  });
});
