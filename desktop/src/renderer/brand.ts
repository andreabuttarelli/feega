import { agoAt } from '../../../packages/desktop-ui/src/ago';

export { mark } from '../../../packages/home-ui/src/mark';

export const ago = (at: number) => agoAt(at, Date.now());
