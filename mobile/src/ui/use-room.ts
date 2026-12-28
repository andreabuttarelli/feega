import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SHOW = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

export enum Edge {
  Screen = 'screen',
  Pane = 'pane'
}

export function useRoom(edge: Edge = Edge.Screen) {
  const { bottom } = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(0);

  useEffect(() => {
    const shown = Keyboard.addListener(SHOW, (event) => setKeyboard(event.endCoordinates.height));
    const hidden = Keyboard.addListener(HIDE, () => setKeyboard(0));

    return () => (shown.remove(), hidden.remove());
  }, []);

  return { safeBottom: edge === Edge.Screen ? bottom : 0, keyboard };
}
