import { LayoutChoice, SettingKey, type Settings } from '../settings';

export enum SideTab {
  Page = 'page',
  Design = 'one design',
  Map = 'map'
}

export const SIDE_TABS = Object.values(SideTab);

export const inChatLayout = (settings: Settings | null): boolean => settings?.[SettingKey.Layout] === LayoutChoice.Chat;
