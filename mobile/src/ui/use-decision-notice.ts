import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { ArrivalNotice, DecisionNotice } from '../notify/decision-notice';
import { onNoticeOpened, phoneNotices } from '../notify/phone-notices';
import { useDeck } from './DeckProvider';
import { usePushDevice } from './use-push';

export function useDecisionNotice(): void {
  const { ready, undecided } = useDeck();
  const device = usePushDevice();
  const notice = useRef(new DecisionNotice(phoneNotices)).current;
  const arrival = device && device.settings.proposals ? ArrivalNotice.Push : ArrivalNotice.Local;

  useEffect(() => {
    notice.setArrival(arrival);
  }, [notice, arrival]);

  useEffect(() => {
    if (ready) {
      notice.counted(undecided);
    }
  }, [notice, ready, undecided]);

  useEffect(() => {
    const changes = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        notice.leave();
      }
      if (state === 'active') {
        notice.back();
      }
    });
    const stopOpening = onNoticeOpened(() => router.navigate('/inbox'));

    return () => {
      changes.remove();
      stopOpening();
      notice.counted(0);
      notice.back();
    };
  }, [notice]);
}
