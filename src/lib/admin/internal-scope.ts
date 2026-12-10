export enum InternalScope {
  Exclude = 'exclude',
  Include = 'include'
}

export const INTERNAL_PARAM = 'internal';

const SCOPES = Object.values(InternalScope);

export function parseInternal(params: URLSearchParams): InternalScope {
  const value = params.get(INTERNAL_PARAM);

  return SCOPES.find((scope) => scope === value) ?? InternalScope.Exclude;
}

export const internalQuery = (scope: InternalScope) => (scope === InternalScope.Exclude ? '' : `${INTERNAL_PARAM}=${scope}`);

export const excludesInternal = (scope: InternalScope) => scope === InternalScope.Exclude;
