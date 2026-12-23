import { describe, expect, it } from 'vitest';
import { Consent } from '../../../packages/carry-on/src/choice';
import { ToHost } from '../messages';
import type { CarryView } from '../host/carry-session';
import { CarryPlace, carryPlaceOf, carryTitle, notNowOf } from './carry-phone';

const NONE: CarryView = { consent: Consent.On, ask: null, offer: null, brought: null, notice: null };
const OFFER = { from: 'Cloud', atMs: 0, when: 'Tuesday', paths: [], summary: '1 board', names: [], others: 0 };
const SIDE = { at: 'today 14:10', lines: [] };
const BROUGHT = { from: 'Cloud', sentences: [], undoRef: 'u', clashes: [] };
const CLASH = { path: 'a', copy: 'b', name: 'home', here: SIDE, there: SIDE };

describe('where carried work shows on the phone', () => {
  it('asks, offers and clashes in a sheet, and says the rest in a note', () => {
    expect(carryPlaceOf({ ...NONE, ask: 'x' }, false)).toBe(CarryPlace.Sheet);
    expect(carryPlaceOf({ ...NONE, offer: OFFER }, false)).toBe(CarryPlace.Sheet);
    expect(carryPlaceOf({ ...NONE, brought: { ...BROUGHT, clashes: [CLASH] } }, false)).toBe(CarryPlace.Sheet);
    expect(carryPlaceOf({ ...NONE, brought: BROUGHT }, false)).toBe(CarryPlace.Note);
    expect(carryPlaceOf({ ...NONE, notice: { code: 'c', message: 'm', fixUrl: null } }, false)).toBe(CarryPlace.Note);
    expect(carryPlaceOf(NONE, false)).toBe(CarryPlace.Hidden);
  });

  it('waits while another sheet is open or the person is editing', () => {
    expect(carryPlaceOf({ ...NONE, offer: OFFER }, true)).toBe(CarryPlace.Hidden);
    expect(carryPlaceOf({ ...NONE, brought: BROUGHT }, true)).toBe(CarryPlace.Hidden);
  });

  it('titles the sheet like the other sheets, in lower case', () => {
    expect(carryTitle({ ...NONE, ask: 'x' })).toBe('keep a copy');
    expect(carryTitle({ ...NONE, offer: OFFER })).toBe('carry on');
    expect(carryTitle({ ...NONE, brought: { ...BROUGHT, clashes: [CLASH] } })).toBe('home changed in both places');
  });

  it('reads the back gesture as not now', () => {
    expect(notNowOf({ ...NONE, offer: OFFER })).toEqual({ kind: ToHost.CarryLater });
    expect(notNowOf({ ...NONE, ask: 'x' })).toEqual({ kind: ToHost.CarryDismiss });
    expect(notNowOf({ ...NONE, brought: { ...BROUGHT, clashes: [CLASH] } })).toEqual({ kind: ToHost.CarryDismiss });
  });
});
