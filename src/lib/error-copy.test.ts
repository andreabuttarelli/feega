import { describe, it, expect } from 'vitest';
import { ErrorAction, errorView, errorId, newErrorId } from './error-copy';

const SIGNED_IN = true;
const SIGNED_OUT = false;

function labels(status: number, loggedIn: boolean): string[] {
  return errorView(status, loggedIn).actions.map((action) => action.label);
}

describe('la pagina di errore sceglie testo e azione dallo stato', () => {
  it.each([
    [404, 'page not found'],
    [500, 'something broke'],
    [401, 'sign in to continue'],
    [403, 'no access'],
    [410, 'this page is gone'],
    [503, 'down for a moment'],
    [418, 'something went wrong']
  ])('%i ha il titolo "%s"', (status, title) => {
    expect(errorView(status, SIGNED_IN).title).toBe(title);
  });

  it('404 riporta all app se c e una sessione, alla home altrimenti', () => {
    expect(errorView(404, SIGNED_IN).actions).toEqual([{ action: ErrorAction.Link, label: 'back to the app', href: '/app' }]);
    expect(errorView(404, SIGNED_OUT).actions).toEqual([{ action: ErrorAction.Link, label: 'back home', href: '/' }]);
  });

  it('500 e 503 offrono di riprovare e di scrivere al supporto', () => {
    for (const status of [500, 503]) {
      expect(labels(status, SIGNED_IN)).toEqual(['try again', 'support@feega.app']);
    }
    expect(errorView(500, SIGNED_IN).actions[0].action).toBe(ErrorAction.Retry);
    expect(errorView(500, SIGNED_IN).actions[1]).toMatchObject({ href: 'mailto:support@feega.app' });
  });

  it('401 e 403 senza sessione portano al login', () => {
    expect(errorView(401, SIGNED_OUT).actions).toEqual([{ action: ErrorAction.Link, label: 'sign in', href: '/login' }]);
    expect(labels(403, SIGNED_OUT)).toEqual(['sign in']);
  });

  it('403 con sessione porta all app e al supporto', () => {
    expect(labels(403, SIGNED_IN)).toEqual(['back to the app', 'support@feega.app']);
  });

  it('410 riporta alla home', () => {
    expect(labels(410, SIGNED_OUT)).toEqual(['back home']);
  });

  it('uno stato 5xx sconosciuto riprova, uno 4xx sconosciuto torna indietro', () => {
    expect(labels(502, SIGNED_IN)).toEqual(['try again', 'support@feega.app']);
    expect(labels(418, SIGNED_IN)).toEqual(['back to the app', 'support@feega.app']);
  });

  it('nessun testo contiene un punto e virgola', () => {
    for (const status of [404, 500, 401, 403, 410, 503, 418]) {
      const view = errorView(status, SIGNED_IN);
      expect(`${view.title} ${view.body}`).not.toContain(';');
    }
  });
});

describe('l id dell errore', () => {
  it('compare solo per gli errori del server', () => {
    expect(errorId(500, 'ab12cd34')).toBe('ab12cd34');
    expect(errorId(404, 'ab12cd34')).toBeUndefined();
  });

  it('un id appena generato e riconosciuto come id', () => {
    const fresh = newErrorId();
    expect(errorId(500, fresh)).toBe(fresh);
  });

  it('ignora un valore che non e un id', () => {
    expect(errorId(500, undefined)).toBeUndefined();
    expect(errorId(500, 'Error: boom at /srv/app.ts:12')).toBeUndefined();
  });
});
