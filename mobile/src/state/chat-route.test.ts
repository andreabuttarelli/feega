import { describe, expect, it } from 'vitest';
import { ChatPlace, CloudAccess, ComputerState, Route, routeOf } from './chat-route';

describe('routeOf', () => {
  const cases: [ChatPlace, ComputerState, CloudAccess, Route][] = [
    [ChatPlace.NewNoProject, ComputerState.On, CloudAccess.Has, Route.Computer],
    [ChatPlace.NewNoProject, ComputerState.On, CloudAccess.None, Route.Computer],
    [ChatPlace.NewNoProject, ComputerState.Off, CloudAccess.Has, Route.Cloud],
    [ChatPlace.NewNoProject, ComputerState.Off, CloudAccess.None, Route.Wait],
    [ChatPlace.ComputerProject, ComputerState.On, CloudAccess.Has, Route.Computer],
    [ChatPlace.ComputerProject, ComputerState.On, CloudAccess.None, Route.Computer],
    [ChatPlace.ComputerProject, ComputerState.Off, CloudAccess.Has, Route.Wait],
    [ChatPlace.ComputerProject, ComputerState.Off, CloudAccess.None, Route.Wait],
    [ChatPlace.CloudProject, ComputerState.On, CloudAccess.Has, Route.Cloud],
    [ChatPlace.CloudProject, ComputerState.On, CloudAccess.None, Route.Cloud],
    [ChatPlace.CloudProject, ComputerState.Off, CloudAccess.Has, Route.Cloud],
    [ChatPlace.CloudProject, ComputerState.Off, CloudAccess.None, Route.Cloud]
  ];

  it.each(cases)('%s with computer %s and cloud %s goes to %s', (place, computer, cloud, expected) => {
    expect(routeOf({ place, computer, cloud })).toBe(expected);
  });
});
