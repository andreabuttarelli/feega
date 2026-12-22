import { useCallback, useEffect, useRef, useState } from 'react';

export enum Load {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

export type Loaded<T> = { state: Load; data: T; error: string; reload: () => void };

export function useLoad<T>(read: () => Promise<T>, empty: T, deps: unknown[]): Loaded<T> {
  const [state, setState] = useState(Load.Loading);
  const [data, setData] = useState<T>(empty);
  const [error, setError] = useState('');
  const run = useRef(0);

  const reload = useCallback(() => {
    const mine = ++run.current;
    setState(Load.Loading);
    read().then(
      (value) => mine === run.current && (setData(value), setState(Load.Ready)),
      (failure) => mine === run.current && (setError(String(failure?.message ?? failure)), setState(Load.Failed))
    );
  }, deps);

  useEffect(reload, [reload]);

  return { state, data, error, reload };
}
