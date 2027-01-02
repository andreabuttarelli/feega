import { NO_PROJECT } from '../transport/types';

export enum ChatPlace {
  NewNoProject = 'new-no-project',
  ComputerProject = 'computer-project',
  CloudProject = 'cloud-project'
}

export enum ComputerState {
  On = 'on',
  Off = 'off'
}

export enum CloudAccess {
  Has = 'has',
  None = 'none'
}

export enum FreePlace {
  Auto = 'auto',
  Computer = 'computer',
  Cloud = 'cloud'
}

export enum Route {
  Computer = 'computer',
  Cloud = 'cloud',
  Wait = 'wait'
}

export type RouteInput = {
  place: ChatPlace;
  computer: ComputerState;
  cloud: CloudAccess;
  free: FreePlace;
};

export const freePlaceOf = (on: string | undefined): FreePlace => Object.values(FreePlace).find((one) => one === on) ?? FreePlace.Auto;

export const headProjectOf = (named: string | undefined): string => (named && named !== NO_PROJECT ? named : '');

export function routeOf({ place, computer, cloud, free }: RouteInput): Route {
  if (place === ChatPlace.CloudProject) {
    return Route.Cloud;
  }

  if (place === ChatPlace.NewNoProject && free === FreePlace.Cloud && cloud === CloudAccess.Has) {
    return Route.Cloud;
  }

  if (computer === ComputerState.On) {
    return Route.Computer;
  }

  if (place === ChatPlace.NewNoProject && free !== FreePlace.Computer && cloud === CloudAccess.Has) {
    return Route.Cloud;
  }

  return Route.Wait;
}
