import { env } from '$env/dynamic/private';

const SWITCH_ON = 'on';

export const undoEnabled = (): boolean => env.STUDIO_UNDO === SWITCH_ON;
