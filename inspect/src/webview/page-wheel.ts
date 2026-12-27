import { PageHeight } from './page-height';

type Wheel = { height: PageHeight; active: string | null; keys: string[] };

export function wheelOwner({ height, active, keys }: Wheel): string | null {
  if (height === PageHeight.Full || active === null) {
    return null;
  }

  return keys.includes(active) ? active : null;
}
