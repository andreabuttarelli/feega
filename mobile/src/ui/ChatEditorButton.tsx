import { router } from 'expo-router';
import { PanelTop } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { Reach, editorFor, unlookedChanges } from '../state/editor-link';
import { color, radius, space, type } from '../theme';
import { Button } from './Button';
import { HeaderAction } from './kit/Header';
import { Sheet } from './Sheet';

const ICON = 22;
const DOT = 10;
const LOOK_POLL_MS = 4000;

export function ChatEditorButton({ chat }: { chat: string }) {
  const { linked, transport, reconnect } = useApp();
  const link = editorFor(chat, linked);
  const [unlooked, setUnlooked] = useState(0);
  const [off, setOff] = useState(false);

  useEffect(() => {
    if (link.reach === Reach.Unknown) {
      return;
    }

    const read = () => void transport.proposals().then((rows) => setUnlooked(unlookedChanges(rows, chat)), () => undefined);
    read();
    const timer = setInterval(read, LOOK_POLL_MS);

    return () => clearInterval(timer);
  }, [transport, chat, link.reach]);

  if (link.reach === Reach.Unknown) {
    return null;
  }

  const press = () => (link.reach === Reach.Ready ? router.push({ pathname: '/editor', params: { host: link.host, chat } }) : setOff(true));

  return (
    <>
      <HeaderAction label={unlooked > 0 ? 'Open the editor, changes to look at' : 'Open the editor'} onPress={press}>
        <View>
          <PanelTop size={ICON} color={color.text} />
          {unlooked > 0 ? <View style={styles.dot} /> : null}
        </View>
      </HeaderAction>
      {off && (
        <Sheet title="Computer is off" onClose={() => setOff(false)}>
          <Text style={styles.note}>The editor opens from your computer. Turn it on and keep Feega open.</Text>
          <Button label="Try again" onPress={() => (reconnect(), setOff(false))} />
        </Sheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', top: -space.s1, right: -space.s1, width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.primary, borderWidth: 2, borderColor: color.panel },
  note: { ...type.body, color: color.text2, paddingBottom: space.s4 }
});
