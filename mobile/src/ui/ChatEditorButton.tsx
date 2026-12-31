import { router } from 'expo-router';
import { PanelTop } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { lastRouteOf } from '../editor/place';
import { chatOf } from '../editor/wide';
import { Reach, changedSince, editorFor } from '../state/editor-link';
import { markSeen, type Seen } from '../state/seen';
import { persisted } from '../persisted';
import { isAway } from '../transport/away';
import { useLeg } from '../transport/trail-book';
import { TAP, color, radius, space, type } from '../theme';
import { Button } from './Button';
import { HeaderAction } from './kit/Header';
import { PageThumb } from './PageThumb';
import { Sheet } from './Sheet';
import { usePageShot } from './use-page-shot';
import { usePhone } from './use-phone';

const ICON = 22;
const DOT = 10;
const LOOK_POLL_MS = 4000;
const LOOKED_KEY = 'feega.editor.looked';

const readLooked = (): Promise<Seen> => persisted.get(LOOKED_KEY).then((text) => (text ? (JSON.parse(text) as Seen) : {}), () => ({}));

const labelOf = (changed: boolean): string => (changed ? 'Open the editor, changes to look at' : 'Open the editor');

export function ChatEditorButton({ chat, project = '' }: { chat: string; project?: string }) {
  const { linked, transport, reconnect } = useApp();
  const leg = useLeg(chat);
  const link = editorFor(leg.chat, linked);
  const [changed, setChanged] = useState(false);
  const [route, setRoute] = useState<string | undefined>(undefined);
  const [off, setOff] = useState(false);
  const phone = usePhone();
  const taken = usePageShot(phone ? project : '');
  const [broken, setBroken] = useState<string | null>(null);
  const shot = taken === broken ? null : taken;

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

  if (link.reach === Reach.Unknown || isAway(leg.chat)) {
    return null;
  }

  const press = () => {
    if (link.reach !== Reach.Ready) {
      setOff(true);

      return;
    }

    void readLooked().then((looked) => persisted.set(LOOKED_KEY, JSON.stringify(markSeen(looked, chat, Date.now()))).catch(() => undefined));
    setChanged(false);
    router.push({ pathname: '/editor', params: { host: link.host, chat: leg.chat, where: project, ...(route && { route }), ...(phone && { from: chatOf(`/thread/${leg.chat}`) ?? leg.chat }) } });
  };

  return (
    <>
      {shot ? (
        <Pressable style={styles.thumb} onPress={press} accessibilityRole="button" accessibilityLabel={labelOf(changed)}>
          <PageThumb uri={shot} changed={changed} onBroken={() => setBroken(shot)} />
        </Pressable>
      ) : (
        <HeaderAction label={labelOf(changed)} onPress={press}>
          <View>
            <PanelTop size={ICON} color={color.text} />
            {changed ? <View style={styles.dot} /> : null}
          </View>
        </HeaderAction>
      )}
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
  thumb: { minWidth: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: -space.s1, right: -space.s1, width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.primary, borderWidth: 2, borderColor: color.panel },
  note: { ...type.body, color: color.text2, paddingBottom: space.s4 }
});
