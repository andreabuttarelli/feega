import { describe, expect, it } from 'vitest';
import { ActionId, Place, matchIntent, type Candidate } from './intent';

const PROJECTS: Candidate[] = [
  { key: '/w/landing', name: 'landing', place: Place.Open },
  { key: '/w/anomalia-leads', name: 'anomalia-leads', place: Place.Recent },
  { key: '/w/bakery', name: 'bakery', place: Place.Recent },
  { key: '/w/studio', name: 'studio', place: Place.Recent },
  { key: 'cloud:shop', name: 'shop', place: Place.Cloud }
];

type Row = [phrase: string, action: ActionId | null, arg?: string, follow?: string];

const DO: Row[] = [
  ['apri landing', ActionId.OpenProject, '/w/landing'],
  ['open landing', ActionId.OpenProject, '/w/landing'],
  ['open the leads one', ActionId.OpenProject, '/w/anomalia-leads'],
  ['apri il progetto bakery', ActionId.OpenProject, '/w/bakery'],
  ['open bakry', ActionId.OpenProject, '/w/bakery'],
  ['apri studo', ActionId.OpenProject, '/w/studio'],
  ['vai su shop', ActionId.OpenProject, 'cloud:shop'],
  ['switch to Landing please', ActionId.OpenProject, '/w/landing'],
  ['open landing and make the title bigger', ActionId.OpenProject, '/w/landing', 'make the title bigger'],
  ['apri bakery e poi cambia il colore del bottone', ActionId.OpenProject, '/w/bakery', 'cambia il colore del bottone'],
  ['bakery', ActionId.OpenProject, '/w/bakery'],
  ["voglio fare un'app per prenotare i tavoli", ActionId.NewProduct, "voglio fare un'app per prenotare i tavoli"],
  ['I want to build a landing for my bakery shop', ActionId.NewProduct, 'I want to build a landing for my bakery shop'],
  ['new product: a habit tracker', ActionId.NewProduct, 'new product: a habit tracker'],
  ['creami una nuova app di ricette', ActionId.NewProduct, 'creami una nuova app di ricette'],
  ['make a dashboard for my sales', ActionId.NewProduct, 'make a dashboard for my sales'],
  ['https://www.figma.com/design/abc123/My-file', ActionId.BringFigma, 'https://www.figma.com/design/abc123/My-file'],
  ['bring in this https://design.penpot.app/#/workspace?file-id=1', ActionId.BringPenpot, 'https://design.penpot.app/#/workspace?file-id=1'],
  ['porta un design da figma', ActionId.BringFigma, ''],
  ['import from penpot', ActionId.BringPenpot, ''],
  ['https://github.com/acme/shop', ActionId.CloneGithub, 'https://github.com/acme/shop'],
  ['git@github.com:acme/shop.git', ActionId.CloneGithub, 'git@github.com:acme/shop.git'],
  ['/Users/me/Sites/portfolio', ActionId.OpenFolder, '/Users/me/Sites/portfolio'],
  ['~/Documents/clients/rossi', ActionId.OpenFolder, '~/Documents/clients/rossi'],
  ['apri una cartella', ActionId.OpenFolder, ''],
  ['open a folder', ActionId.OpenFolder, ''],
  ['impostazioni', ActionId.OpenSettings],
  ['open settings', ActionId.OpenSettings],
  ['accedi', ActionId.SignIn],
  ['sign in', ActionId.SignIn],
  ['aggiorna feega', ActionId.Update]
];

describe('local intent match', () => {
  it.each(DO)('%s', (phrase, action, arg, follow) => {
    const outcome = matchIntent(phrase, PROJECTS);
    expect(outcome.kind).toBe('do');
    if (outcome.kind !== 'do') {
      return;
    }
    expect(outcome.step.action).toBe(action);
    arg !== undefined && expect(outcome.step.arg).toBe(arg);
    follow !== undefined && expect(outcome.step.follow.toLowerCase()).toBe(follow.toLowerCase());
  });

  it('shows rows when two projects fit', () => {
    const two = matchIntent('apri leads', [...PROJECTS, { key: '/w/leads-old', name: 'leads-old', place: Place.Recent }]);
    expect(two.kind).toBe('pick');
    expect(two.kind === 'pick' && two.steps.map((step) => step.arg)).toEqual(expect.arrayContaining(['/w/anomalia-leads', '/w/leads-old']));
  });

  it('hands what it does not understand to the agent', () => {
    expect(matchIntent('what is the weather like in a spreadsheet of unicorns', PROJECTS).kind).toBe('none');
    expect(matchIntent('   ', PROJECTS).kind).toBe('none');
  });
});
