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

export enum Route {
  Computer = 'computer',
  Cloud = 'cloud',
  Wait = 'wait'
}

export type RouteInput = {
  place: ChatPlace;
  computer: ComputerState;
  cloud: CloudAccess;
};

export function routeOf({ place, computer, cloud }: RouteInput): Route {
  if (place === ChatPlace.CloudProject) {
    return Route.Cloud;
  }

  if (computer === ComputerState.On) {
    return Route.Computer;
  }

  if (place === ChatPlace.NewNoProject && cloud === CloudAccess.Has) {
    return Route.Cloud;
  }

  return Route.Wait;
}
