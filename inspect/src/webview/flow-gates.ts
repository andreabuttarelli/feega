import { isLoginPath } from '../login-page';

export enum Gate {
  Public = 'public',
  Protected = 'protected'
}

export type Gates = Record<string, Gate>;

export const gateOf = (route: string, landed: string | null): Gate => (landed !== null && isLoginPath(landed) && !isLoginPath(route) ? Gate.Protected : Gate.Public);

export const loginRouteOf = (routes: string[]): string | null => routes.find(isLoginPath) ?? null;

export async function probeGates(routes: string[], land: (route: string) => Promise<string | null>, heard: (route: string, gate: Gate) => void = () => undefined): Promise<Gates> {
  const gates: Gates = {};

  for (const route of routes) {
    gates[route] = gateOf(route, await land(route));
    heard(route, gates[route]);
  }

  return gates;
}
