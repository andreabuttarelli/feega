import { DataKind } from './data-mode';

export const NEW_VIEW = 'new-view';

export const NEW_VIEW_REQUEST = 'Make me a new view of this project that shows: ';

const SEPARATOR = ':';

export const viewKey = (kind: DataKind, id: string) => `${kind}${SEPARATOR}${id}`;

export const viewOfKey = (key: string): { kind: DataKind; id: string } | null => {
  const at = key.indexOf(SEPARATOR);
  const kind = Object.values(DataKind).find((one) => one === key.slice(0, at));

  return kind ? { kind, id: key.slice(at + 1) } : null;
};
