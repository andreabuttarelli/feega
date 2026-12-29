import { BAR_HEIGHT } from '../state/float-bar';
import { radius } from '../theme';

export const BAR_EDGE = 'rgba(255,255,255,0.1)';
export const BAR_GLASS = 'rgba(30,30,30,0.86)';

export const barLook = { height: BAR_HEIGHT, borderRadius: radius.full, backgroundColor: BAR_GLASS, borderWidth: 1, borderColor: BAR_EDGE } as const;
