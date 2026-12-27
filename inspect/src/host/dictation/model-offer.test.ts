import { describe, expect, it } from 'vitest';
import { modelOffer } from './model-offer';

describe('asking before a speech model is downloaded', () => {
  it('names the language and the size of the Italian model', () => {
    expect(modelOffer('it-IT')).toBe("Italian needs Apple's speech model on this Mac (340 MB). Download it?");
  });

  it('reads the language from an underscore locale too', () => {
    expect(modelOffer('en_US')).toContain('English');
  });

  it('does not invent a size for a language it has not measured', () => {
    expect(modelOffer('fr-FR')).toBe("French needs Apple's speech model on this Mac (a few hundred MB). Download it?");
  });
});
