export enum Visibility {
  Private = 'private',
  Public = 'public',
  Unknown = 'unknown'
}

export enum WipPlace {
  GithubRef = 'github-ref',
  PrivateCopy = 'private-copy'
}

export const PUBLIC_WIP = WipPlace.PrivateCopy;

export const WIP_PLACE: Record<Visibility, WipPlace> = {
  [Visibility.Private]: WipPlace.GithubRef,
  [Visibility.Public]: PUBLIC_WIP,
  [Visibility.Unknown]: PUBLIC_WIP
};

type Asks = { visibility?: (repo: string) => Promise<Visibility> };

export async function visibilityOf(gh: Asks, repo: string): Promise<Visibility> {
  try {
    return (await gh.visibility?.(repo)) ?? Visibility.Unknown;
  } catch {
    return Visibility.Unknown;
  }
}

export const wipPlaceOf = (visibility: Visibility): WipPlace => WIP_PLACE[visibility];
