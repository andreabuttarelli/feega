import { Kind } from './utterances.mjs';

const SAMANTHA = { voice: 'Samantha', locale: 'en-US' };
const DANIEL = { voice: 'Daniel', locale: 'en-GB' };
const KAREN = { voice: 'Karen', locale: 'en-AU' };
const MOIRA = { voice: 'Moira', locale: 'en-IE' };
const ALICE = { voice: 'Alice', locale: 'it-IT' };

export const JUDGE_LOUD_ROOMS = new Set(['j-en-04-okay-so', 'j-it-12-question', 'j-en-07-long']);

export const JUDGE_UTTERANCES = [
  { id: 'j-en-01-background', ...KAREN, kind: Kind.Finished, script: 'Change the background to dark grey.', words: 'change the background to dark grey' },
  { id: 'j-en-02-logo', ...MOIRA, kind: Kind.Finished, script: 'Can you put the logo in the center of the page?', words: 'can you put the logo in the center of the page' },
  { id: 'j-en-03-below', ...SAMANTHA, kind: Kind.MidPause, script: 'Add a button [[slnc 700]] below the headline.', words: 'add a button below the headline' },
  { id: 'j-en-04-okay-so', ...DANIEL, kind: Kind.Continuing, script: 'Okay, so [[slnc 1000]] I want the cards to have more space between them.', words: 'okay so i want the cards to have more space between them' },
  { id: 'j-en-05-undo', ...KAREN, kind: Kind.Command, script: 'Undo.', words: 'undo' },
  { id: 'j-en-06-sticky', ...MOIRA, kind: Kind.Hard, script: 'Make the menu sticky [[slnc 1500]] and hide it on mobile.', words: 'make the menu sticky and hide it on mobile' },
  { id: 'j-en-07-long', ...SAMANTHA, kind: Kind.Finished, script: 'Use the same font for every heading and make the body text a little lighter.', words: 'use the same font for every heading and make the body text a little lighter' },
  { id: 'j-en-08-sections', ...DANIEL, kind: Kind.Continuing, script: 'First the hero, [[slnc 900]] then the pricing table, [[slnc 900]] then the footer.', words: 'first the hero then the pricing table then the footer' },
  { id: 'j-en-09-do-it', ...SAMANTHA, kind: Kind.Command, script: 'Yes, do it.', words: 'yes do it' },
  { id: 'j-en-10-mobile', ...KAREN, kind: Kind.Finished, script: 'Show me the mobile version.', words: 'show me the mobile version' },
  { id: 'j-it-11-background', ...ALICE, kind: Kind.Finished, script: 'Cambia lo sfondo in grigio scuro.', words: 'cambia lo sfondo in grigio scuro' },
  { id: 'j-it-12-question', ...ALICE, kind: Kind.Finished, script: 'Puoi mettere il logo al centro della pagina?', words: 'puoi mettere il logo al centro della pagina' },
  { id: 'j-it-13-sotto', ...ALICE, kind: Kind.MidPause, script: 'Aggiungi un pulsante [[slnc 700]] sotto il titolo.', words: 'aggiungi un pulsante sotto il titolo' },
  { id: 'j-it-14-allora', ...ALICE, kind: Kind.Continuing, script: 'Allora, [[slnc 1000]] vorrei le schede più distanziate.', words: 'allora vorrei le schede più distanziate' },
  { id: 'j-it-15-annulla', ...ALICE, kind: Kind.Command, script: 'Annulla.', words: 'annulla' },
  { id: 'j-it-16-menu', ...ALICE, kind: Kind.Hard, script: 'Rendi il menu fisso [[slnc 1500]] e nascondilo su mobile.', words: 'rendi il menu fisso e nascondilo su mobile' },
  { id: 'j-it-17-carattere', ...ALICE, kind: Kind.Finished, script: 'Usa lo stesso carattere per tutti i titoli e rendi il testo un po più chiaro.', words: 'usa lo stesso carattere per tutti i titoli e rendi il testo un po più chiaro' },
  { id: 'j-it-18-sezioni', ...ALICE, kind: Kind.Continuing, script: 'Prima la sezione principale, [[slnc 900]] poi la tabella dei prezzi, [[slnc 900]] poi il piè di pagina.', words: 'prima la sezione principale poi la tabella dei prezzi poi il piè di pagina' },
  { id: 'j-it-19-fallo', ...ALICE, kind: Kind.Command, script: 'Sì, fallo.', words: 'sì fallo' },
  { id: 'j-it-20-telefono', ...ALICE, kind: Kind.Finished, script: 'Fammi vedere la versione per telefono.', words: 'fammi vedere la versione per telefono' }
];
