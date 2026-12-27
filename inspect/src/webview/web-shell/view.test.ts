import { describe, expect, it } from 'vitest';
import { deskOf, homeViewOf, type WebState } from './view';
import { StartAct } from '../home/start-screen';

const state: WebState = {
  email: 'a@feega.app',
  projects: [
    { id: 'p1', name: 'Northwind', at: '2026-12-27T10:00:00.000Z', sandbox: false },
    { id: 'p2', name: 'Studio', at: '2026-12-26T10:00:00.000Z', sandbox: true }
  ]
};

describe('web shell view', () => {
  it('shows every project as a recent and no engine attached', () => {
    const view = homeViewOf(state);

    expect(view.recents.map((one) => one.name)).toEqual(['Northwind', 'Studio']);
    expect(view.agent).toBeNull();
    expect(view.email).toBe('a@feega.app');
  });

  it('asks where to work with the two engines on the start screen', () => {
    const { start } = homeViewOf(state);

    expect(start?.title).toBe('where should I work?');
    expect(start?.actions.map((one) => one.id)).toEqual([StartAct.Device, StartAct.Cloud]);
  });

  it('draws the rail from the same projects with none running', () => {
    const desk = deskOf(state);

    expect(desk.projects.map((one) => one.key)).toEqual(['p1', 'p2']);
    expect(desk.projects.every((one) => !one.current && !one.working)).toBe(true);
    expect(desk.signedIn).toBe(true);
    expect(desk.cloud).toEqual([{ id: 'p2', name: 'Studio' }]);
  });

  it('is signed out without an email', () => {
    expect(deskOf({ ...state, email: null }).signedIn).toBe(false);
  });
});
