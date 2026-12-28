import { router } from 'expo-router';
import { PanelTop } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { tapped } from '../editor/layer';
import { lastRouteOf } from '../editor/place';
import { Reach, changedSince, editorFor } from '../state/editor-link';
import { markSeen, type Seen } from '../state/seen';
import { persisted } from '../persisted';
import { color, radius, space, type } from '../theme';
import { Button } from './Button';
import { HeaderAction } from './kit/Header';
import { Sheet } from './Sheet';

const ICON = 22;
const DOT = 10;
const LOOK_POLL_MS = 4000;
const LOOKED_KEY = 'feega.editor.looked';

const readLooked = (): Promise<Seen> => persisted.get(LOOKED_KEY).then((text) => (text ? (JSON.parse(text) as Seen) : {}), () => ({}));

export function ChatEditorButton({ chat, project = '' }: { chat: string; project?: string }) {
  const { linked, transport, reconnect } = useApp();
  const link = editorFor(chat, linked);
  const [changed, setChanged] = useState(false);
  const [route, setRoute] = useState<string | undefined>(undefined);
  const [off, setOff] = useState(false);

  useEffect(() => {
    if (link.reach === Reach.Unknown) {
      return;
    }

    const read = () =>
      void Promise.all([transport.proposals(), transport.listThreads(), readLooked()]).then(
        ([rows, threads, looked]) => (setRoute(lastRouteOf(rows, chat)), setChanged(changedSince(rows, chat, threads.find((thread) => thread.id === chat)?.updatedAt ?? 0, looked[chat]))),
        () => undefined
      );
    read();
    const timer = setInterval(read, LOOK_POLL_MS);

    return () => clearInterval(timer);
  }, [transport, chat, link.reach]);

  if (link.reach === Reach.Unknown) {
    return null;
  }

  const press = () => {
    if (link.reach !== Reach.Ready) {
      setOff(true);

      return;
    }

    void readLooked().then((looked) => persisted.set(LOOKED_KEY, JSON.stringify(markSeen(looked, chat, Date.now()))).catch(() => undefined));
    setChanged(false);
    tapped(Date.now());
    router.push({ pathname: '/editor', params: { host: link.host, chat, where: project, ...(route && { route }) } });
  };

  return (
    <>
      <HeaderAction label={changed ? 'Open the editor, changes to look at' : 'Open the editor'} onPress={press}>
        <View>
          <PanelTop size={ICON} color={color.text} />
          {changed ? <View style={styles.dot} /> : null}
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
