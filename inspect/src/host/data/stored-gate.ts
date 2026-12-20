import type { ActionsGate } from './action-host';

type Deps = { read: () => Record<string, true> | undefined; write: (value: Record<string, true>) => unknown; root: () => string };

const SEPARATOR = '::';

export function storedGate({ read, write, root }: Deps): ActionsGate {
  const keyOf = (id: string) => `${root()}${SEPARATOR}${id}`;

  return {
    enabled: (id) => read()?.[keyOf(id)] === true,
    enable: (id) => void write({ ...read(), [keyOf(id)]: true })
  };
}
