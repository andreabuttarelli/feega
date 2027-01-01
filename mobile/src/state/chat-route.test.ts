import { describe, expect, it } from 'vitest';
import { headProjectOf, ChatPlace, CloudAccess, ComputerState, FreePlace, Route, routeOf } from './chat-route';
import { NO_PROJECT } from '../transport/types';

describe('routeOf', () => {
  const cases: [ChatPlace, ComputerState, CloudAccess, FreePlace, Route][] = [
    [ChatPlace.NewNoProject, ComputerState.On, CloudAccess.Has, FreePlace.Auto, Route.Computer],
    [ChatPlace.NewNoProject, ComputerState.On, CloudAccess.None, FreePlace.Auto, Route.Computer],
    [ChatPlace.NewNoProject, ComputerState.Off, CloudAccess.Has, FreePlace.Auto, Route.Cloud],
    [ChatPlace.NewNoProject, ComputerState.Off, CloudAccess.None, FreePlace.Auto, Route.Wait],
    [ChatPlace.NewNoProject, ComputerState.On, CloudAccess.Has, FreePlace.Cloud, Route.Cloud],
    [ChatPlace.NewNoProject, ComputerState.On, CloudAccess.None, FreePlace.Cloud, Route.Computer],
    [ChatPlace.NewNoProject, ComputerState.Off, CloudAccess.Has, FreePlace.Cloud, Route.Cloud],
    [ChatPlace.NewNoProject, ComputerState.Off, CloudAccess.None, FreePlace.Cloud, Route.Wait],
    [ChatPlace.NewNoProject, ComputerState.On, CloudAccess.Has, FreePlace.Computer, Route.Computer],
    [ChatPlace.NewNoProject, ComputerState.Off, CloudAccess.Has, FreePlace.Computer, Route.Wait],
    [ChatPlace.ComputerProject, ComputerState.On, CloudAccess.Has, FreePlace.Auto, Route.Computer],
    [ChatPlace.ComputerProject, ComputerState.On, CloudAccess.None, FreePlace.Auto, Route.Computer],
    [ChatPlace.ComputerProject, ComputerState.Off, CloudAccess.Has, FreePlace.Auto, Route.Wait],
    [ChatPlace.ComputerProject, ComputerState.Off, CloudAccess.None, FreePlace.Auto, Route.Wait],
    [ChatPlace.ComputerProject, ComputerState.On, CloudAccess.Has, FreePlace.Cloud, Route.Computer],
    [ChatPlace.ComputerProject, ComputerState.Off, CloudAccess.Has, FreePlace.Cloud, Route.Wait],
    [ChatPlace.CloudProject, ComputerState.On, CloudAccess.Has, FreePlace.Auto, Route.Cloud],
    [ChatPlace.CloudProject, ComputerState.On, CloudAccess.None, FreePlace.Auto, Route.Cloud],
    [ChatPlace.CloudProject, ComputerState.Off, CloudAccess.Has, FreePlace.Auto, Route.Cloud],
    [ChatPlace.CloudProject, ComputerState.Off, CloudAccess.None, FreePlace.Auto, Route.Cloud],
    [ChatPlace.CloudProject, ComputerState.On, CloudAccess.Has, FreePlace.Cloud, Route.Cloud]
  ];

  it.each(cases)('%s with computer %s, cloud %s and free %s goes to %s', (place, computer, cloud, free, expected) => {
    expect(routeOf({ place, computer, cloud, free })).toBe(expected);
  });
});

describe('headProjectOf', () => {
  it('names only a project that was picked', () => {
    expect(headProjectOf(undefined)).toBe('');
    expect(headProjectOf(NO_PROJECT)).toBe('');
    expect(headProjectOf('atlas')).toBe('atlas');
  });
});
