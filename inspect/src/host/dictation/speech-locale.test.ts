import { describe, expect, it } from 'vitest';
import { AUTO_LANGUAGE, speechLocale } from './speech-locale';

const pick = (chosen: string, ui: string, system: string) => speechLocale({ chosen, ui, system });

describe('the language the recognizer listens in', () => {
  it('uses the language the user chose', () => {
    expect(pick('fr-FR', 'it', 'en-US')).toBe('fr-FR');
  });

  it('follows the editor language when nothing is chosen', () => {
    expect(pick(AUTO_LANGUAGE, 'it', 'en-US')).toBe('it-IT');
  });

  it('completes a bare language into a region the recognizer knows', () => {
    expect(pick(AUTO_LANGUAGE, 'pt-br', 'en-US')).toBe('pt-BR');
    expect(pick(AUTO_LANGUAGE, 'es', 'en-US')).toBe('es-ES');
  });

  it('falls back to the system locale, then to English', () => {
    expect(pick(AUTO_LANGUAGE, '', 'de-DE')).toBe('de-DE');
    expect(pick(AUTO_LANGUAGE, 'xx', 'yy')).toBe('en-US');
  });

  it('ignores a chosen language it cannot recognise', () => {
    expect(pick('klingon', 'it', 'en-US')).toBe('it-IT');
  });
});
