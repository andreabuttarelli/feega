import { Folder } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SHELL_TOKENS } from '../../../../packages/desktop-ui/src/shell';
import { PixelBar } from '../../editor/PixelBar';
import { LEAVE_LINE, percentLine, type Opening } from '../../editor/opening';
import { color, face, font, radius, space, type } from '../../theme';
import { useLayout } from '../Centered';
import { Mark } from '../Mark';
import { useMoving } from '../pixel/use-moving';
import { usePageShot } from '../use-page-shot';
import { Dots } from './Dots';
import { OpeningChat } from './OpeningChat';

const MARK = 22;
const PILL = 28;
const FRAME_SHARE = 0.9;
const BAR_SHARE = 0.5;
const FRAME_RATIO = 1.6;
const FRAME_RADIUS = 4;
const SHOT_OPACITY = 0.35;

type Props = { name: string; chat: string; opening: Opening; onLeave: () => void };

export function WideOpening({ name, chat, opening, onLeave }: Props) {
  const { chatWidth } = useLayout();
  const { top, bottom } = useSafeAreaInsets();
  const moving = useMoving();
  const shot = usePageShot(name);
  const [stage, setStage] = useState(0);
  const [shown, setShown] = useState(false);
  const frame = Math.round(stage * FRAME_SHARE);
  const bar = Math.round(stage * BAR_SHARE);

  return (
    <View style={[styles.root, { paddingTop: top, paddingBottom: bottom + SHELL_TOKENS.gap }]} accessibilityLabel={`opening ${name}`}>
      <View style={styles.bar}>
        <Pressable style={styles.mark} onPress={onLeave} accessibilityRole="button" accessibilityLabel="Back to projects">
          <Mark size={MARK} />
        </Pressable>
        {name ? (
          <View style={styles.pill}>
            <Folder size={SHELL_TOKENS.icon} color={SHELL_TOKENS.text2} />
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.panes}>
        <View style={[styles.chat, { width: chatWidth }]}>
          <OpeningChat chat={chat} project={name} />
        </View>
        <View style={styles.stage} onLayout={(event) => setStage(event.nativeEvent.layout.width)}>
          <Dots />
          {shot ? (
            <View style={shown ? [styles.frame, { width: frame, height: frame / FRAME_RATIO }] : styles.waiting}>
              <Image source={{ uri: shot }} style={styles.shot} resizeMode="cover" onLoad={() => setShown(true)} />
            </View>
          ) : null}
          {bar > 0 ? <PixelBar screenWidth={bar} fraction={opening.progress} moving={moving} /> : null}
          <Text style={styles.step}>{[opening.words, percentLine(opening.percent)].filter(Boolean).join('  ')}</Text>
          <Text style={styles.leave}>{LEAVE_LINE}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: SHELL_TOKENS.bg },
  bar: { height: SHELL_TOKENS.tabHeight, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: SHELL_TOKENS.pad },
  mark: { width: SHELL_TOKENS.tabHeight, height: SHELL_TOKENS.tabHeight, alignItems: 'center', justifyContent: 'center' },
  pill: { height: PILL, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: SHELL_TOKENS.pad, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.card },
  name: { color: SHELL_TOKENS.text, fontFamily: face.body, fontSize: font.label },
  panes: { flex: 1, flexDirection: 'row', gap: SHELL_TOKENS.gap, paddingHorizontal: SHELL_TOKENS.gap },
  chat: { borderRadius: SHELL_TOKENS.paneRadius, overflow: 'hidden', backgroundColor: color.card },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: SHELL_TOKENS.paneRadius, overflow: 'hidden', backgroundColor: SHELL_TOKENS.stage },
  waiting: { width: 1, height: 1, opacity: 0 },
  frame: { marginBottom: space.s6, borderRadius: FRAME_RADIUS, overflow: 'hidden', backgroundColor: SHELL_TOKENS.card },
  shot: { ...StyleSheet.absoluteFill, opacity: SHOT_OPACITY },
  step: { ...type.body, color: SHELL_TOKENS.text2, marginTop: space.s4 },
  leave: { ...type.small, color: SHELL_TOKENS.text3, marginTop: space.s2 }
});
