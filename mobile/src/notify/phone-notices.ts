import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { NoticePort } from './decision-notice';
import { PushPermission, PushPlatform, type PushTokenPort } from './device-registry';
import { LOCAL_NOTICE_ID, type NoticeTap } from './push-link';

const CHANNEL = 'decisions';

const PUSH_CHANNELS = [
  { id: 'answers', name: 'Needs your answer', importance: Notifications.AndroidImportance.HIGH },
  { id: 'finished', name: 'Finished', importance: Notifications.AndroidImportance.DEFAULT },
  { id: 'proposals', name: 'New proposals', importance: Notifications.AndroidImportance.DEFAULT }
] as const;

const quiet = (work: Promise<unknown>): void => void work.catch(() => undefined);

const triggerIn = (seconds: number): Notifications.NotificationTriggerInput =>
  seconds === 0 ? { channelId: CHANNEL } : { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: CHANNEL };

const makeChannels = async (): Promise<void> => {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Decisions', importance: Notifications.AndroidImportance.DEFAULT });

  for (const channel of PUSH_CHANNELS) {
    await Notifications.setNotificationChannelAsync(channel.id, { name: channel.name, importance: channel.importance });
  }
};

const platformOf = (): PushPlatform | null => {
  if (Platform.OS === 'ios') {
    return PushPlatform.Ios;
  }

  if (Platform.OS === 'android') {
    return PushPlatform.Android;
  }

  return null;
};

const projectIdOf = (): string | null => {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const raw = Constants.easConfig?.projectId ?? extra?.eas?.projectId;

  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null;
};

const tapOf = (response: Notifications.NotificationResponse | null): NoticeTap | null => {
  if (!response) {
    return null;
  }

  const data = response.notification.request.content.data as { link?: unknown } | undefined;

  return { id: response.notification.request.identifier, link: data?.link };
};

export const phoneNotices: NoticePort = {
  badge: (count) => quiet(Notifications.setBadgeCountAsync(count)),
  show: (text, seconds) => quiet(makeChannels().then(() => Notifications.scheduleNotificationAsync({ identifier: LOCAL_NOTICE_ID, content: { title: text }, trigger: triggerIn(seconds) }))),
  clear: () => {
    quiet(Notifications.cancelScheduledNotificationAsync(LOCAL_NOTICE_ID));
    quiet(Notifications.dismissNotificationAsync(LOCAL_NOTICE_ID));
  }
};

export const pushTokenPort: PushTokenPort = {
  platform: platformOf,
  permission: async () => {
    const { status } = await Notifications.getPermissionsAsync();

    return status === Notifications.PermissionStatus.GRANTED ? PushPermission.Granted : PushPermission.NotGranted;
  },
  token: async () => {
    const projectId = projectIdOf();
    if (!projectId) {
      return null;
    }

    await makeChannels();
    const token = await Notifications.getExpoPushTokenAsync({ projectId });

    return token.data;
  }
};

export const canAskNotices = async (): Promise<boolean> => (await Notifications.getPermissionsAsync()).status === Notifications.PermissionStatus.UNDETERMINED;

export const askNotices = async (): Promise<void> => {
  await makeChannels();
  await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
};

export const onNoticeOpened = (open: () => void): (() => void) => {
  const listening = Notifications.addNotificationResponseReceivedListener((response) => {
    if (response.notification.request.identifier === LOCAL_NOTICE_ID) {
      open();
    }
  });

  return () => listening.remove();
};

export const onPushTap = (open: (tap: NoticeTap) => void): (() => void) => {
  const listening = Notifications.addNotificationResponseReceivedListener((response) => {
    const tap = tapOf(response);
    if (tap) {
      open(tap);
    }
  });

  return () => listening.remove();
};

export const lastPushTap = async (): Promise<NoticeTap | null> => tapOf(await Notifications.getLastNotificationResponseAsync());

export const clearLastPushTap = (): void => quiet(Notifications.clearLastNotificationResponseAsync());
