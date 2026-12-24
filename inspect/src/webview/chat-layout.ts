import { LayoutChoice, SettingKey, type Settings } from '../settings';
import { Size } from './sizes';
import { ALL_DEVICES } from './flow-devices.svelte';

export enum SideTab {
  Page = 'page',
  Design = 'one design',
  Map = 'map'
}

export enum Extra {
  Boards = 'boards',
  Components = 'components',
  Bar = 'full bar'
}

export const SIDE_TABS = Object.values(SideTab);
export const EXTRAS = Object.values(Extra);

export const DEVICE_CHOICES: { label: string; size: string }[] = [
  { label: 'desktop', size: Size.Desktop },
  { label: 'tablet', size: Size.Tablet },
  { label: 'phone', size: Size.Phone },
  { label: 'all', size: ALL_DEVICES }
];

export const LEFT_PX = 264;
export const CHAT_DEFAULT_PX = 560;
export const CHAT_MIN_PX = 300;
export const CHAT_MAX_PX = 900;
export const CHAT_SLIM_PX = 340;

export const clampChat = (px: number): number => Math.min(CHAT_MAX_PX, Math.max(CHAT_MIN_PX, Math.round(px)));

export const inChatLayout = (settings: Settings | null): boolean => settings?.[SettingKey.Layout] === LayoutChoice.Chat;
