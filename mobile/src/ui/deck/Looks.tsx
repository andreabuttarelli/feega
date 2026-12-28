import { ChevronRight } from 'lucide-react-native';
import { useMemo, type Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Decision } from '../../../../packages/swipe-model/src';
import { color, face, space } from '../../theme';
import { AnswerWord, BLUE, ORANGE } from './Answer';
import { CardText } from './CardText';
import { Dissolve } from './Dissolve';
import { TopScrim } from './TopScrim';
import { Draggable, YesMode, type DragHandle } from './Draggable';
import { paletteFor } from './palette';
import { BASE_CLEAR } from './Heroes';
import { PixelField } from './PixelField';
import { Veil } from './Veil';
import type { CardData, Size } from './types';

export enum Look {
  Poster = 'poster',
  Stage = 'stage',
  Story = 'story'
}

export const GROUND = '#080808';

export type Frame = { screen: Size; top: number; bottom: number };

export type LayoutProps = {
  card: CardData;
  frame: Frame;
  x: SharedValue<number>;
  yes: YesMode;
  peek?: boolean;
  onDecide: (decision: Decision.Yes | Decision.No) => void;
  onOpen: () => void;
  ref?: Ref<DragHandle>;
};

export const HEADER_HEIGHT = 56;
export const BAR_HEIGHT = 64;
export const BAR_GAP = 12;
const EDGE = 8;
const DISSOLVE_CELL = 9;
const DISSOLVE_HEIGHT = 96;
const TOP_SCRIM = 120;
const HERO_SHARE = 0.7;
const STAGE_MARGIN = 24;
const STAGE_RADIUS = 30;
const POSTER_RADIUS = 34;
const STORY_RADIUS = 34;
const STORY_TOP = 10;
const WHO_BAND = 40;
const SCRIM_SHARE = 0.56;
const STORY_HERO_SHARE = 0.7;

function DetailsPill({ onOpen }: { onOpen: () => void }) {
  return (
    <Pressable style={styles.pill} onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open the details">
      <Text style={styles.pillText}>Details</Text>
      <ChevronRight size={14} color={color.bright} strokeWidth={2.4} />
    </Pressable>
  );
}

const barSpace = (frame: Frame): number => frame.bottom + BAR_GAP + BAR_HEIGHT + BAR_GAP;

function Body({ peek, x, yes, onDecide, handle, style, children }: { peek?: boolean; x: SharedValue<number>; yes: YesMode; onDecide: LayoutProps['onDecide']; handle?: Ref<DragHandle>; style: object; children: React.ReactNode }) {
  if (peek) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Draggable x={x} yes={yes} onDecide={onDecide} style={style} ref={handle}>
      {children}
    </Draggable>
  );
}

export function PosterCard({ card, frame, x, yes, peek, onDecide, onOpen, ref }: LayoutProps) {
  const left = EDGE;
  const top = frame.top + HEADER_HEIGHT;
  const width = frame.screen.width - EDGE * 2;
  const height = frame.screen.height - top - barSpace(frame);
  const hero = { width, height: Math.round(height * HERO_SHARE), clear: BASE_CLEAR };

  return (
    <View pointerEvents={peek ? 'none' : 'auto'} style={{ position: 'absolute', left, top, width, height }}>
      <Body peek={peek} x={x} yes={yes} onDecide={onDecide} handle={ref} style={[styles.poster, { borderRadius: POSTER_RADIUS }]}>
        <View style={{ width, height: hero.height }}>{card.hero(hero)}</View>
        <View style={[styles.dissolve, { top: hero.height - DISSOLVE_HEIGHT }]}>
          <Dissolve width={width} height={DISSOLVE_HEIGHT} cell={DISSOLVE_CELL} ground={GROUND} />
        </View>
        <TopScrim width={width} height={TOP_SCRIM} />
        {peek ? null : (
          <>
            <View style={styles.posterWho}>
              <CardText.Who card={card} />
              <DetailsPill onOpen={onOpen} />
            </View>
            <Pressable style={[styles.posterWords, { top: hero.height - space.s6 }]} onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open the details">
              <CardText.Words card={card} />
            </Pressable>
            <AnswerWord x={x} yesWord={card.yesWord} noWord="No" />
          </>
        )}
      </Body>
    </View>
  );
}

export function StageCard({ card, frame, x, yes, peek, onDecide, onOpen, ref }: LayoutProps) {
  const width = frame.screen.width - STAGE_MARGIN * 2;
  const top = frame.top + HEADER_HEIGHT;
  const room = frame.screen.height - top - barSpace(frame);
  const hero = { width, height: Math.round(room * 0.6), clear: BASE_CLEAR };

  return (
    <View pointerEvents={peek ? 'none' : 'auto'} style={{ position: 'absolute', left: STAGE_MARGIN, top, width, height: room }}>
      <Body peek={peek} x={x} yes={yes} onDecide={onDecide} handle={ref} style={{ width, height: room }}>
        <View style={[styles.stage, { width, height: hero.height, borderRadius: STAGE_RADIUS }]}>
          {card.hero(hero)}
          <TopScrim width={width} height={TOP_SCRIM} />
          {peek ? null : (
            <View style={styles.stageWho}>
              <CardText.Who card={card} />
              <DetailsPill onOpen={onOpen} />
            </View>
          )}
        </View>
        {peek ? null : (
          <>
            <Pressable style={styles.stageWords} onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open the details">
              <CardText.Words card={card} />
            </Pressable>
            <AnswerWord x={x} yesWord={card.yesWord} noWord="No" />
          </>
        )}
      </Body>
    </View>
  );
}

export function StoryCard({ card, frame, x, yes, peek, onDecide, onOpen, ref }: LayoutProps) {
  const top = frame.top + STORY_TOP;
  const size = { width: frame.screen.width, height: frame.screen.height - top };
  const scrim = Math.round(size.height * SCRIM_SHARE);
  const storyWho = frame.top + HEADER_HEIGHT - top + space.s2;

  return (
    <View pointerEvents={peek ? 'none' : 'auto'} style={{ position: 'absolute', left: 0, top, width: size.width, height: size.height }}>
      <Body peek={peek} x={x} yes={yes} onDecide={onDecide} handle={ref} style={[styles.story, { borderTopLeftRadius: STORY_RADIUS, borderTopRightRadius: STORY_RADIUS }]}>
        <View style={size}>{card.hero({ width: size.width, height: Math.round(size.height * STORY_HERO_SHARE), clear: storyWho + WHO_BAND })}</View>
        <Svg width={size.width} height={scrim} style={styles.scrim} pointerEvents="none">
          <Defs>
            <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={GROUND} stopOpacity="0" />
              <Stop offset="0.5" stopColor={GROUND} stopOpacity="0.9" />
              <Stop offset="1" stopColor={GROUND} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect width={size.width} height={scrim} fill="url(#scrim)" />
        </Svg>
        <TopScrim width={size.width} height={TOP_SCRIM + frame.top} />
        {peek ? null : (
          <>
            <View style={[styles.storyWho, { top: storyWho }]}>
              <CardText.Who card={card} />
              <DetailsPill onOpen={onOpen} />
            </View>
            <Pressable style={[styles.storyWords, { bottom: BAR_HEIGHT + BAR_GAP * 2 + frame.bottom }]} onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open the details">
              <CardText.Words card={card} />
            </Pressable>
            <AnswerWord x={x} yesWord={card.yesWord} noWord="No" />
          </>
        )}
      </Body>
    </View>
  );
}

export const LAYOUTS = { [Look.Poster]: PosterCard, [Look.Stage]: StageCard, [Look.Story]: StoryCard };

export enum Backdrop {
  Solid = 'solid',
  Chats = 'chats'
}

const BACKDROP: Record<Backdrop, { field: number; dim: number; blur: number }> = {
  [Backdrop.Solid]: { field: 1, dim: 1, blur: 1 },
  [Backdrop.Chats]: { field: 0.3, dim: 0.46, blur: 0.5 }
};

export function Ground({ look, card, x, size, backdrop }: { look: Look; card: CardData; x: SharedValue<number>; size: Size; backdrop: Backdrop }) {
  const colors = paletteFor(card.look);
  const yes = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, 130], [0, 0.5], 'clamp') }));
  const no = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-130, 0], [0.5, 0], 'clamp') }));
  const field = useMemo(() => GROUND_FIELD[look], [look]);
  const mix = BACKDROP[backdrop];

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <PixelField colors={colors} width={size.width} height={size.height} cellPx={field.cell} blurPx={field.blur} style={{ opacity: mix.field }} />
      <Veil blurPx={field.veilBlur * mix.blur} dim={backdrop === Backdrop.Chats ? mix.dim : field.dim} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: ORANGE }, yes]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: BLUE }, no]} />
    </View>
  );
}

const GROUND_FIELD: Record<Look, { cell: number; blur: number; veilBlur: number; dim: number }> = {
  [Look.Poster]: { cell: 16, blur: 5, veilBlur: 18, dim: 0.62 },
  [Look.Stage]: { cell: 14, blur: 6, veilBlur: 10, dim: 0.28 },
  [Look.Story]: { cell: 18, blur: 4, veilBlur: 22, dim: 0.7 }
};

const styles = StyleSheet.create({
  poster: { flex: 1, overflow: 'hidden', backgroundColor: GROUND },
  dissolve: { position: 'absolute', left: 0, right: 0 },
  posterWho: { position: 'absolute', top: space.s4, left: space.s4, right: space.s4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  posterWords: { position: 'absolute', left: space.gutter, right: space.gutter },
  stage: { overflow: 'hidden', backgroundColor: GROUND, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 30, shadowOffset: { width: 0, height: 18 } },
  stageWho: { position: 'absolute', left: space.s4, right: space.s4, top: space.s4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stageWords: { paddingTop: space.gutter, paddingHorizontal: space.s1 },
  story: { flex: 1, overflow: 'hidden', backgroundColor: GROUND },
  scrim: { position: 'absolute', left: 0, bottom: 0 },
  storyWho: { position: 'absolute', left: space.gutter, right: space.gutter, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  storyWords: { position: 'absolute', left: space.gutter, right: space.gutter },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 28, paddingLeft: 12, paddingRight: 8, borderRadius: 14, backgroundColor: 'rgba(8,8,8,0.7)' },
  pillText: { fontFamily: face.strong, fontSize: 12, color: color.bright }
});
