import { Bell } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { askNotices, canAskNotices } from '../notify/phone-notices';
import { phonePush } from '../notify/phone-push';
import { color } from '../theme';
import { HeaderAction } from './kit/Header';

const ICON = 20;

export function NoticeButton() {
  const [canAsk, setCanAsk] = useState(false);

  useEffect(() => void canAskNotices().then(setCanAsk, () => undefined), []);

  if (!canAsk) {
    return null;
  }

  const ask = () => void askNotices().then(() => phonePush.register()).then(canAskNotices).then(setCanAsk, () => undefined);

  return (
    <HeaderAction label="Notify me about decisions" onPress={ask}>
      <Bell size={ICON} color={color.text} />
    </HeaderAction>
  );
}
