import { useApp } from '../app-state';
import type { Transport } from './types';

export const useTransport = (): Transport => {
  const { transport } = useApp();
  if (!transport) {
    throw new Error('useTransport needs a connection');
  }

  return transport;
};
