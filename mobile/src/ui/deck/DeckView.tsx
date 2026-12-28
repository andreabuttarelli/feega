import { Clock, Pencil, Undo2, X } from 'lucide-react-native';
import { useRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardKind, Decision, timeLeft } from '../../../../packages/swipe-model/src';
import { color, face, space } from '../../theme';
import { YesMode, type DragHandle } from './Draggable';
import { BAR_GAP, BAR_HEIGHT, Backdrop, Ground, HEADER_HEIGHT, LAYOUTS, Look, type Frame } from './Looks';
import type { CardData } from './types';

const ACTION_SIZE = 64;
const YES_FONT = 19;
const SEGMENT_HEIGHT = 4;
const PEEK_SCALE = 0.93;
const PEEK_LIFT = 46;
const ICON = 20;
const PEEK_BLUR_PX = 7;
const PEEK = { transform: [{ scale: PEEK_SCALE }, { translateY: -PEEK_LIFT }], opacity: 0.7, ...(Platform.OS === 'web' ? { filter: `blur(${PEEK_BLUR_PX}px)` } : {}) } as object;

export enum Mode {
  Asking = 'asking',
  Confirming = 'confirming'
}

type Props = {
  look: Look;
  cards: CardData[];
  at: number;
  total: number;
  measuredMs: number[];
  mode?: Mode;
  canUndo?: boolean;
  startX?: number;
  behind?: ReactNode;
  onDecide: (decision: Decision) => void;
  onOpen: () => void;
  onClose: () => void;
  onUndo: () => void;
  onConfirm: () => void;
  onNotNow: () => void;
};

export function Segments({ total, at }: { total: number; at: number }) {
  return (
    <View style={styles.segments}>
      {Array.from({ length: total }, (_, index) => (
        <View key={index} style={[styles.segment, index < at && styles.segmentDone, index === at && styles.segmentNow]} />
      ))}
    </View>
  );
}

export function DeckView({ look, cards, at, total, measuredMs, mode = Mode.Asking, canUndo = false, startX = 0, behind, onDecide, onOpen, onClose, onUndo, onConfirm, onNotNow }: Props) {
  const insets = useSafeAreaInsets();
  const x = useSharedValue(startX);
  const handle = useRef<DragHandle>(null);
  const card = cards[0];
  const next = cards[1];
  const Layout = LAYOUTS[look];
  const screen = useWindowDimensions();
  const frame: Frame = { screen, top: insets.top, bottom: insets.bottom };
  const yes = mode === Mode.Confirming || card.kind === CardKind.Outside ? YesMode.Ask : YesMode.Fling;
  const left = timeLeft(measuredMs, total - at);
  const count = `${at + 1} of ${total}${left ? ` · ${left}` : ''}`;

  return (
    <View style={styles.root}>
      {behind ? <View style={StyleSheet.absoluteFill}>{behind}</View> : null}
      <Ground look={look} card={card} x={x} size={screen} backdrop={behind ? Backdrop.Chats : Backdrop.Solid} />
      <View style={[styles.header, { top: insets.top }]}>
        <Pressable style={styles.icon} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close, decide later">
          <X size={ICON} color={color.bright} />
        </Pressable>
        <View style={styles.progress}>
          <Segments total={total} at={at} />
          <Text style={styles.count}>{count}</Text>
        </View>
        <Pressable style={styles.icon} onPress={() => onDecide(Decision.Later)} accessibilityRole="button" accessibilityLabel="Later">
          <Clock size={ICON} color={color.bright} />
        </Pressable>
        <Pressable style={styles.icon} onPress={() => onDecide(Decision.Change)} accessibilityRole="button" accessibilityLabel="Ask for a change">
          <Pencil size={ICON} color={color.bright} />
        </Pressable>
      </View>
      {next ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, PEEK]}>
          <Layout card={next} frame={frame} x={x} yes={YesMode.Fling} peek onDecide={() => undefined} onOpen={() => undefined} />
        </View>
      ) : null}
      <Layout card={card} frame={frame} x={x} yes={yes} onDecide={onDecide} onOpen={onOpen} ref={handle} />
      <View style={[styles.bar, { bottom: insets.bottom + BAR_GAP }]}>
        {mode === Mode.Confirming ? (
          <>
            <Pressable style={styles.no} onPress={onNotNow} accessibilityRole="button" accessibilityLabel="Not now">
              <Text style={styles.noText}>Not now</Text>
            </Pressable>
            <Pressable style={styles.yes} onPress={onConfirm} accessibilityRole="button" accessibilityLabel={card.yesLabel}>
              <Text style={styles.yesText}>{card.yesLabel}</Text>
            </Pressable>
          </>
        ) : (
          <>
            {canUndo ? (
              <Pressable style={styles.undo} onPress={onUndo} accessibilityRole="button" accessibilityLabel="Undo the last decision">
                <Undo2 size={22} color={color.bright} strokeWidth={2.2} />
              </Pressable>
            ) : null}
            <Pressable style={styles.round} onPress={() => handle.current?.fling(Decision.No)} accessibilityRole="button" accessibilityLabel="No">
              <X size={26} color={color.bright} strokeWidth={2.2} />
            </Pressable>
            <Pressable style={styles.yes} onPress={() => handle.current?.fling(Decision.Yes)} accessibilityRole="button" accessibilityLabel={card.yesLabel}>
              <Text style={styles.yesText} numberOfLines={1}>{card.yesLabel}</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#080808' },
  header: { position: 'absolute', left: 0, right: 0, height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space.s1, paddingHorizontal: space.s3, zIndex: 5 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(8,8,8,0.55)' },
  progress: { flex: 1, gap: 6, paddingHorizontal: space.s2 },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: SEGMENT_HEIGHT, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)' },
  segmentDone: { backgroundColor: color.bright },
  segmentNow: { backgroundColor: 'rgba(255,255,255,0.62)' },
  count: { fontFamily: face.strong, fontSize: 12, lineHeight: 16, color: color.bright, textAlign: 'center' },
  bar: { position: 'absolute', left: space.gutter, right: space.gutter, height: BAR_HEIGHT, flexDirection: 'row', gap: space.s3, zIndex: 5 },
  round: { width: ACTION_SIZE, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: BAR_HEIGHT / 2, backgroundColor: 'rgba(8,8,8,0.72)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
  no: { width: 124, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: BAR_HEIGHT / 2, backgroundColor: 'rgba(8,8,8,0.72)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)' },
  noText: { fontFamily: face.strong, fontSize: 17, color: color.bright },
  yes: { flex: 1, height: BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s2, borderRadius: BAR_HEIGHT / 2, backgroundColor: color.primary },
  yesText: { fontFamily: face.strong, fontSize: YES_FONT, color: color.primaryInk, letterSpacing: -0.2 },
  undo: { width: 52, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: BAR_HEIGHT / 2, backgroundColor: 'rgba(8,8,8,0.72)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.28)' }
});
