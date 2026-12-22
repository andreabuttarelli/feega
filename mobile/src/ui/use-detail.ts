import { useCallback, useEffect, useState } from 'react';
import { DETAIL_DEFAULT, detailOf, type ChatDetail } from '../state/detail';
import { useTransport } from '../transport/context';

export function useDetail(): [ChatDetail, (level: ChatDetail) => void] {
  const transport = useTransport();
  const [level, setLevel] = useState<ChatDetail>(DETAIL_DEFAULT);

  useEffect(() => transport.detail((value) => setLevel(detailOf(value))), [transport]);

  const choose = useCallback(
    (next: ChatDetail) => {
      setLevel(next);
      transport.setDetail(next);
    },
    [transport]
  );

  return [level, choose];
}
