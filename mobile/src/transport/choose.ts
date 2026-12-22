import { Route, type Transport } from './types';

export { Route };

export enum HostPresence {
  Online = 'online',
  Offline = 'offline'
}

const ROUTE_OF: Record<HostPresence, Route> = {
  [HostPresence.Online]: Route.Host,
  [HostPresence.Offline]: Route.Cloud
};

export const chooseTransport = (adapters: Record<Route, Transport>, presence: HostPresence): Transport => adapters[ROUTE_OF[presence]];
