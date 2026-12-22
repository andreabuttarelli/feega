import type { EditAsk } from '../messages';

const MOUNT_PATH = '/__feega/mount';

export const fromBoardItem = (ask: Pick<EditAsk, 'route'>): boolean => ask.route?.startsWith(MOUNT_PATH) === true;
