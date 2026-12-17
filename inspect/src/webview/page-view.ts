import { frameKey } from './flow-boxes';
import type { Devices } from './flow-layout';
import { Size } from './sizes';

const EXTRA_DEVICES = [Size.Tablet, Size.Phone];

export const PLAY_KEY = 'KeyP';

export const pageKeys = (route: string): string[] => [Size.Desktop, ...EXTRA_DEVICES].map((size) => frameKey(route, size));

export const pageDevices = (route: string): Devices => ({ [route]: EXTRA_DEVICES });

export const focusedKey = (route: string, selected: string | null): string => (selected !== null && pageKeys(route).includes(selected) ? selected : frameKey(route, Size.Desktop));

export const liveKeys = (route: string, selected: string | null, hovered: string | null): string[] => [...new Set([focusedKey(route, selected), ...(hovered !== null && pageKeys(route).includes(hovered) ? [hovered] : [])])];
