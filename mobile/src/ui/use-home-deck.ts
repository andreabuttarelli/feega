import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useDeck } from './DeckProvider';

enum Place {
  Over = 'over',
  Aside = 'aside'
}

const LEFT = 'background';
const BACK = 'active';

export function useHomeDeck(openChat: string | null) {
  const { ready, waiting, visit } = useDeck();
  const [place, setPlace] = useState(Place.Over);
  const chat = useRef(openChat);
  const away = useRef(false);

  useEffect(() => {
    if (ready && waiting === 0) {
      setPlace(Place.Aside);
    }
  }, [ready, waiting]);

  useEffect(() => {
    if (chat.current !== openChat) {
      chat.current = openChat;
      setPlace(Place.Aside);
    }
  }, [openChat]);

  useEffect(() => {
    const changes = AppState.addEventListener('change', (state) => {
      if (state === LEFT) {
        away.current = true;
      }
      if (state === BACK && away.current) {
        away.current = false;
        setPlace(Place.Over);
      }
    });

    return () => changes.remove();
  }, []);

  const open = useCallback(() => {
    visit();
    setPlace(Place.Over);
  }, [visit]);
  const putAside = useCallback(() => setPlace(Place.Aside), []);

  return { over: place === Place.Over && waiting > 0, open, putAside };
}
