import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { NoticePort } from './decision-notice';

const NOTICE = 'feega.decisions';
const CHANNEL = 'decisions';

const quiet = (work: Promise<unknown>): void => void work.catch(() => undefined);

const triggerIn = (seconds: number): Notifications.NotificationTriggerInput =>
  seconds === 0 ? { channelId: CHANNEL } : { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: CHANNEL };

const makeChannel = async (): Promise<void> => {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Decisions', importance: Notifications.AndroidImportance.DEFAULT });
  }
};

export const phoneNotices: NoticePort = {
  badge: (count) => quiet(Notifications.setBadgeCountAsync(count)),
  show: (text, seconds) => quiet(makeChannel().then(() => Notifications.scheduleNotificationAsync({ identifier: NOTICE, content: { title: text }, trigger: triggerIn(seconds) }))),
  clear: () => {
    quiet(Notifications.cancelScheduledNotificationAsync(NOTICE));
    quiet(Notifications.dismissNotificationAsync(NOTICE));
  }
};

export const canAskNotices = async (): Promise<boolean> => (await Notifications.getPermissionsAsync()).status === Notifications.PermissionStatus.UNDETERMINED;

export const askNotices = async (): Promise<void> => {
  await makeChannel();
  await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
};

export const onNoticeOpened = (open: () => void): (() => void) => {
  const listening = Notifications.addNotificationResponseReceivedListener((response) => response.notification.request.identifier === NOTICE && open());

  return () => listening.remove();
};
