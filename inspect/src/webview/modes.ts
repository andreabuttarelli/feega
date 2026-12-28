import { Mode } from '../messages';

export const MODE_KEYS: Record<Exclude<Mode, Mode.Interact>, string> = { [Mode.Design]: 'd', [Mode.Navigate]: 'n' };

const TOOL_KEYS: Record<string, Mode> = { e: Mode.Design, h: Mode.Navigate, i: Mode.Interact };

export const toolKeyOf = (e: { key: string; shiftKey: boolean }): Mode | null => (e.shiftKey ? null : (TOOL_KEYS[e.key.toLowerCase()] ?? null));

export const modeOfKey = (key: string): Mode | null => (Object.entries(MODE_KEYS).find(([, k]) => k === key.toLowerCase())?.[0] as Mode | undefined) ?? null;
