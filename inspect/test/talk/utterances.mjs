export const Kind = { Finished: 'finished', Continuing: 'continuing', MidPause: 'mid-pause', Hard: 'hard', Command: 'command' };

const SAMANTHA = { voice: 'Samantha', locale: 'en-US' };
const DANIEL = { voice: 'Daniel', locale: 'en-GB' };
const ALICE = { voice: 'Alice', locale: 'it-IT' };

export const UTTERANCES = [
  { id: 'en-01-button', ...SAMANTHA, kind: Kind.Finished, script: 'Make the button bigger.', words: 'make the button bigger' },
  { id: 'en-02-title', ...DANIEL, kind: Kind.Finished, script: 'Move the title to the left and make it blue.', words: 'move the title to the left and make it blue' },
  { id: 'en-03-short-pause', ...SAMANTHA, kind: Kind.MidPause, script: 'Make the header [[slnc 600]] a bit smaller.', words: 'make the header a bit smaller' },
  { id: 'en-04-um-then-pause', ...DANIEL, kind: Kind.Continuing, script: 'Um, make the logo bigger, and then [[slnc 1200]] change the colour to orange.', words: 'make the logo bigger and then change the colour to orange' },
  { id: 'en-05-question', ...SAMANTHA, kind: Kind.Finished, script: 'Can you add a footer with three links?', words: 'can you add a footer with three links' },
  { id: 'en-06-open-list', ...DANIEL, kind: Kind.Continuing, script: 'Add a header, a footer, [[slnc 1000]] and a sidebar.', words: 'add a header a footer and a sidebar' },
  { id: 'en-07-yes', ...SAMANTHA, kind: Kind.Finished, script: 'Yes, go ahead.', words: 'yes go ahead' },
  { id: 'en-08-stop', ...DANIEL, kind: Kind.Command, script: 'Stop.', words: 'stop' },
  { id: 'en-09-hard-pause', ...SAMANTHA, kind: Kind.Hard, script: 'Make the header smaller [[slnc 1300]] and bolder.', words: 'make the header smaller and bolder' },
  { id: 'en-10-long-list', ...DANIEL, kind: Kind.Finished, script: 'Make the card radius bigger, the shadow softer, and the border thinner.', words: 'make the card radius bigger the shadow softer and the border thinner' },
  { id: 'it-11-button', ...ALICE, kind: Kind.Finished, script: 'Rendi il pulsante più grande.', words: 'rendi il pulsante più grande' },
  { id: 'it-12-title', ...ALICE, kind: Kind.Finished, script: 'Sposta il titolo a sinistra e cambia il colore in blu.', words: 'sposta il titolo a sinistra e cambia il colore in blu' },
  { id: 'it-13-allora-pause', ...ALICE, kind: Kind.Continuing, script: 'Allora, [[slnc 1200]] vorrei il logo più piccolo.', words: 'allora vorrei il logo più piccolo' },
  { id: 'it-14-ehm', ...ALICE, kind: Kind.Finished, script: 'Ehm, aggiungi un footer con tre link.', words: 'aggiungi un footer con tre link' },
  { id: 'it-15-fermati', ...ALICE, kind: Kind.Command, script: 'Fermati.', words: 'fermati' },
  { id: 'it-16-si-vai', ...ALICE, kind: Kind.Finished, script: 'Sì, vai.', words: 'sì vai' },
  { id: 'it-17-comma-pause', ...ALICE, kind: Kind.Continuing, script: "Metti un'immagine a destra, [[slnc 900]] e un testo a sinistra.", words: 'metti un immagine a destra e un testo a sinistra' },
  { id: 'it-18-question', ...ALICE, kind: Kind.Finished, script: 'Puoi cambiare il font del titolo?', words: 'puoi cambiare il font del titolo' },
  { id: 'it-19-poi-pause', ...ALICE, kind: Kind.Continuing, script: 'Rendilo più grande poi [[slnc 1500]] spostalo in alto.', words: 'rendilo più grande poi spostalo in alto' },
  { id: 'it-20-long-list', ...ALICE, kind: Kind.Finished, script: "Cambia lo sfondo in grigio chiaro, aggiungi un'ombra leggera, e arrotonda gli angoli.", words: 'cambia lo sfondo in grigio chiaro aggiungi un ombra leggera e arrotonda gli angoli' }
];
