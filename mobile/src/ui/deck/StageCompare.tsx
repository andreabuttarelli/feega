import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  Motion,
  OPEN_ON_NOW_MS,
  PictureSlot,
  PicturesKind,
  Reveal,
  Side,
  WIPE_MS,
  beginWipe,
  finishWipe,
  holdNow,
  pickSide,
  picturesKindOf,
  releaseHold,
  startCompare,
  visibleSide,
  type CompareState,
  type FieldChange
} from '../../../../packages/swipe-model/src';
import { Feel, feel } from '../../haptics';
import { openPage } from '../../state/open-page';
import type { Look } from '../../../../packages/faces/src';
import { useTransport } from '../../transport/context';
import type { Picture, Pictures } from '../../transport/types';
import { PageFailed } from '../PageFailed';
import { PageFrame } from '../PageFrame';
import { ProjectFace } from '../ProjectFace';
import { TAP, color, face, radius, stageColor, stageFont, stageLeading, stageRadius, stageSize, stageSpace } from '../tokens';
import { DEFAULT_CROP, cropOf, type Crop, type Size } from './crop';
import { PixelField } from './PixelField';

const FIELD_CELL = 12;
const FIELD_BLUR = 3;
const HOLD_MS = 180;
const WIPE_LINE = 2;
const PHONE_WIDTH = 430;
const WAITING_TEXT = 'Taking the pictures of the page';
const NEW_PAGE_TEXT = 'New page';

const asked = new Map<string, Promise<Pictures>>();

enum ShotPhase {
  Loading = 'loading',
  Ready = 'ready',
  Failed = 'failed'
}

type LoadedShots =
  | { phase: ShotPhase.Loading }
  | { phase: ShotPhase.Ready; pictures: Pictures }
  | { phase: ShotPhase.Failed; reason: string };

function useCompareReveal(resetKey: string) {
  const reduced = useReducedMotion();
  const motion = reduced ? Motion.Reduced : Motion.Full;
  const [state, setState] = useState<CompareState>(() => startCompare(motion));
  const wipe = useSharedValue(motion === Motion.Reduced ? 1 : 0);

  const finish = useCallback(() => {
    setState((current) => finishWipe(current));
  }, []);

  useEffect(() => {
    const initial = startCompare(motion);
    setState(initial);
    cancelAnimation(wipe);
    wipe.value = initial.shown === Side.New ? 1 : 0;
  }, [resetKey, motion, wipe]);

  useEffect(() => {
    if (state.reveal !== Reveal.Opening) {
      return;
    }

    const timer = setTimeout(() => {
      setState((current) => beginWipe(current));
    }, OPEN_ON_NOW_MS);

    return () => clearTimeout(timer);
  }, [state.reveal]);

  useEffect(() => {
    if (state.reveal !== Reveal.Wiping) {
      return;
    }

    wipe.value = withTiming(1, { duration: WIPE_MS, easing: Easing.inOut(Easing.cubic) }, (done) => {
      if (done) {
        scheduleOnRN(finish);
      }
    });
  }, [state.reveal, wipe, finish]);

  useEffect(() => {
    if (state.reveal !== Reveal.Resting) {
      return;
    }

    cancelAnimation(wipe);
    wipe.value = visibleSide(state) === Side.New ? 1 : 0;
  }, [state, wipe]);

  const choose = useCallback((side: Side) => {
    feel(Feel.Select);
    setState((current) => pickSide(current, side));
  }, []);

  const hold = useCallback(() => {
    feel(Feel.Light);
    setState((current) => holdNow(current));
  }, []);

  const release = useCallback(() => {
    setState((current) => releaseHold(current));
  }, []);

  return { state, shown: visibleSide(state), wipe, choose, hold, release };
}

function NowNewSwitch({ active, onPick }: { active: Side; onPick: (side: Side) => void }) {
  return (
    <View style={styles.switchBar} accessibilityRole="tablist">
      <Pressable
        style={[styles.switchItem, active === Side.Now && styles.switchActive]}
        onPress={() => onPick(Side.Now)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active === Side.Now }}
        accessibilityLabel="Show Now"
      >
        <Text style={[styles.switchLabel, active === Side.Now && styles.switchLabelActive]}>Now</Text>
      </Pressable>
      <Pressable
        style={[styles.switchItem, active === Side.New && styles.switchActive]}
        onPress={() => onPick(Side.New)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active === Side.New }}
        accessibilityLabel="Show New"
      >
        <Text style={[styles.switchLabel, active === Side.New && styles.switchLabelActive]}>New</Text>
      </Pressable>
    </View>
  );
}

export function NewPageCaption() {
  return (
    <View style={styles.captionBar}>
      <Text style={styles.captionText}>{NEW_PAGE_TEXT}</Text>
    </View>
  );
}

function WaitingFrame({ colors, children }: { colors: readonly string[]; children: ReactNode }) {
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const measure = (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout);

  return (
    <View style={styles.cardFrame} onLayout={measure}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <PixelField colors={colors} width={box.width} height={box.height} cellPx={FIELD_CELL} blurPx={FIELD_BLUR} />
      </View>
      <View style={styles.waiting}>{children}</View>
    </View>
  );
}

function WipePicturePair({ beforeUri, afterUri, crop = DEFAULT_CROP }: { beforeUri: string; afterUri: string; crop?: Crop }) {
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const { state, shown, wipe, choose, hold, release } = useCompareReveal(`${beforeUri}|${afterUri}`);
  const measure = (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout);
  const placed = box.width > 0 && box.height > 0 ? cropOf(box, crop) : null;
  const wiping = state.reveal === Reveal.Wiping;

  const clipStyle = useAnimatedStyle(() => ({ width: wipe.value * box.width }), [box.width]);
  const lineStyle = useAnimatedStyle(
    () => ({
      opacity: wiping ? 1 : 0,
      transform: [{ translateX: wipe.value * box.width - WIPE_LINE / 2 }]
    }),
    [box.width, wiping]
  );

  return (
    <View style={styles.column}>
      <Pressable
        style={styles.cardFrame}
        onLayout={measure}
        delayLongPress={HOLD_MS}
        onLongPress={hold}
        onPressOut={release}
        accessibilityLabel={shown === Side.Now ? 'Showing Now. Release to return' : 'Showing New. Press and hold to see Now'}
      >
        {placed ? (
          <>
            <Image source={{ uri: beforeUri }} resizeMode="stretch" style={[styles.shot, placed]} />
            <Animated.View pointerEvents="none" style={[styles.clip, clipStyle]}>
              <Image source={{ uri: afterUri }} resizeMode="stretch" style={[styles.shot, placed]} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.wipeLine, lineStyle]} />
          </>
        ) : null}
      </Pressable>
      <NowNewSwitch active={shown} onPick={choose} />
    </View>
  );
}

function SinglePagePicture({ uri, crop = DEFAULT_CROP }: { uri: string; crop?: Crop }) {
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const measure = (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout);
  const placed = box.width > 0 && box.height > 0 ? cropOf(box, crop) : null;

  return (
    <View style={styles.column}>
      <View style={styles.cardFrame} onLayout={measure}>
        {placed ? <Image source={{ uri }} resizeMode="stretch" style={[styles.shot, placed]} accessibilityLabel="New page picture" /> : null}
      </View>
      <NewPageCaption />
    </View>
  );
}

const slotOf = (picture: Picture): PictureSlot => ('uri' in picture ? PictureSlot.Ready : PictureSlot.Missing);

const reasonOf = (pictures: Pictures): string => {
  if ('reason' in pictures.after) {
    return pictures.after.reason;
  }

  return 'reason' in pictures.before ? pictures.before.reason : 'Could not take the pictures';
};

export function StagePictures({ id, colors }: { id: string; colors: readonly string[] }) {
  const transport = useTransport();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<LoadedShots>({ phase: ShotPhase.Loading });

  useEffect(() => {
    let active = true;
    const known = asked.get(id) ?? transport.pictures(id);
    asked.set(id, known);
    setLoaded({ phase: ShotPhase.Loading });

    known.then(
      (pictures) => {
        if (!active) {
          return;
        }

        setLoaded({ phase: ShotPhase.Ready, pictures });
      },
      (error: Error) => {
        asked.delete(id);
        if (!active) {
          return;
        }

        setLoaded({ phase: ShotPhase.Failed, reason: error.message });
      }
    );

    return () => {
      active = false;
    };
  }, [transport, id, attempt]);

  const retry = () => {
    asked.delete(id);
    setAttempt((count) => count + 1);
  };

  if (loaded.phase === ShotPhase.Loading) {
    return (
      <WaitingFrame colors={colors}>
        <Text style={styles.waitText}>{WAITING_TEXT}</Text>
      </WaitingFrame>
    );
  }

  if (loaded.phase === ShotPhase.Failed) {
    return (
      <WaitingFrame colors={colors}>
        <Text style={styles.waitText}>{loaded.reason}</Text>
        <Pressable style={styles.retry} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </WaitingFrame>
    );
  }

  const { before, after } = loaded.pictures;
  const kind = picturesKindOf(slotOf(before), slotOf(after));

  if (kind === PicturesKind.Both && 'uri' in before && 'uri' in after) {
    return <WipePicturePair beforeUri={before.uri} afterUri={after.uri} />;
  }

  if (kind === PicturesKind.NewPage && 'uri' in after) {
    return <SinglePagePicture uri={after.uri} />;
  }

  return (
    <WaitingFrame colors={colors}>
      <Text style={styles.waitText}>{reasonOf(loaded.pictures)}</Text>
      <Pressable style={styles.retry} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
        <Text style={styles.retryText}>Try again</Text>
      </Pressable>
    </WaitingFrame>
  );
}

export function StageUrlCompare({ beforeUrl, afterUrl, title }: { beforeUrl: string; afterUrl: string; title: string }) {
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const [failed, setFailed] = useState<string | null>(null);
  const hasBefore = beforeUrl !== '';
  const { state, shown, wipe, choose, hold, release } = useCompareReveal(`${beforeUrl}|${afterUrl}`);
  const measure = (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout);
  const scale = box.width > 0 ? box.width / PHONE_WIDTH : 0;
  const pageHeight = scale > 0 ? box.height / scale : 0;
  const wiping = state.reveal === Reveal.Wiping;
  const openUrl = hasBefore && shown === Side.Now ? beforeUrl : afterUrl;

  const clipStyle = useAnimatedStyle(() => ({ width: wipe.value * box.width }), [box.width]);
  const lineStyle = useAnimatedStyle(
    () => ({
      opacity: wiping ? 1 : 0,
      transform: [{ translateX: wipe.value * box.width - WIPE_LINE / 2 }]
    }),
    [box.width, wiping]
  );

  return (
    <View style={styles.column}>
      <Pressable
        style={styles.cardFrame}
        onLayout={measure}
        onPress={() => openPage({ url: openUrl, title })}
        delayLongPress={HOLD_MS}
        onLongPress={hasBefore ? hold : undefined}
        onPressOut={hasBefore ? release : undefined}
        accessibilityLabel={hasBefore ? `Open ${title} full screen. Press and hold to see Now` : `Open ${title} full screen`}
      >
        {scale > 0 && pageHeight > 0 ? (
          hasBefore ? (
            <>
              <View pointerEvents="none" style={{ width: PHONE_WIDTH, height: pageHeight, transform: [{ scale }], transformOrigin: 'top left' }}>
                <PageFrame url={beforeUrl} onFail={() => setFailed(beforeUrl)} />
              </View>
              <Animated.View pointerEvents="none" style={[styles.clip, clipStyle]}>
                <View style={{ width: PHONE_WIDTH, height: pageHeight, transform: [{ scale }], transformOrigin: 'top left' }}>
                  <PageFrame url={afterUrl} onFail={() => setFailed(afterUrl)} />
                </View>
              </Animated.View>
              <Animated.View pointerEvents="none" style={[styles.wipeLine, lineStyle]} />
            </>
          ) : (
            <View pointerEvents="none" style={{ width: PHONE_WIDTH, height: pageHeight, transform: [{ scale }], transformOrigin: 'top left' }}>
              <PageFrame url={afterUrl} onFail={() => setFailed(afterUrl)} />
            </View>
          )
        ) : null}
        {failed === openUrl && <PageFailed />}
      </Pressable>
      {hasBefore ? <NowNewSwitch active={shown} onPick={choose} /> : <NewPageCaption />}
    </View>
  );
}

export function TextChangeCard({ changes }: { changes: FieldChange[] }) {
  return (
    <View style={styles.cardFrame}>
      <ScrollView contentContainerStyle={styles.textCard} showsVerticalScrollIndicator={false}>
        {changes.map((change, index) => (
          <View key={`${change.label}-${index}`} style={styles.textBlock}>
            {change.label !== '' ? <Text style={styles.fieldLabel}>{change.label}</Text> : null}
            <Text style={styles.oldLine}>{change.before}</Text>
            <Text style={styles.newLine}>{change.after}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function FallbackStage({ look, colors }: { look: Look; colors: readonly string[] }) {
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const measure = (event: LayoutChangeEvent) => setBox(event.nativeEvent.layout);

  return (
    <View style={styles.cardFrame} onLayout={measure}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <PixelField colors={colors} width={box.width} height={box.height} cellPx={FIELD_CELL} blurPx={FIELD_BLUR} />
      </View>
      <View style={styles.centre}>
        <ProjectFace look={look} size={stageSize.fallbackFace} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: stageSpace.md },
  cardFrame: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: stageRadius.card,
    backgroundColor: stageColor.stageBg,
    shadowColor: stageColor.shadow,
    shadowOpacity: 0.6,
    shadowRadius: stageRadius.card,
    shadowOffset: { width: 0, height: 18 }
  },
  shot: { position: 'absolute' },
  clip: { position: 'absolute', top: 0, left: 0, bottom: 0, overflow: 'hidden' },
  wipeLine: { position: 'absolute', top: 0, bottom: 0, left: 0, width: WIPE_LINE, backgroundColor: stageColor.wipeEdge },
  switchBar: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    padding: stageSpace.xs,
    gap: stageSpace.xs,
    borderRadius: radius.full,
    backgroundColor: stageColor.switchBg,
    borderWidth: 1,
    borderColor: stageColor.switchBorder
  },
  switchItem: {
    minHeight: stageSize.switchHeight,
    minWidth: TAP,
    paddingHorizontal: stageSpace.xl,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center'
  },
  switchActive: { backgroundColor: stageColor.switchActive },
  switchLabel: { fontFamily: face.strong, fontSize: stageFont.switch, lineHeight: stageLeading.risk, color: color.text2 },
  switchLabelActive: { color: color.bright },
  captionBar: { alignItems: 'center', justifyContent: 'center', minHeight: stageSize.switchHeight },
  captionText: { fontFamily: face.strong, fontSize: stageFont.switch, lineHeight: stageLeading.risk, color: color.text2 },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: stageSpace.xl, paddingHorizontal: stageSpace.cardMargin },
  waitText: { fontFamily: face.body, fontSize: stageFont.wait, lineHeight: stageLeading.wait, color: color.bright, textAlign: 'center' },
  retry: {
    minHeight: TAP,
    paddingHorizontal: stageSpace.cardMargin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: stageRadius.retry,
    borderWidth: 1.5,
    borderColor: color.bright
  },
  retryText: { fontFamily: face.strong, fontSize: stageFont.wait, color: color.bright },
  textCard: { flexGrow: 1, justifyContent: 'center', gap: stageSpace.xl, padding: stageSpace.cardMargin },
  textBlock: { gap: stageSpace.md },
  fieldLabel: { fontFamily: face.strong, fontSize: stageFont.badge, lineHeight: stageLeading.badge, color: color.text3, textTransform: 'uppercase' },
  oldLine: {
    fontFamily: face.body,
    fontSize: stageFont.diff,
    lineHeight: stageLeading.diff,
    color: color.text3,
    textDecorationLine: 'line-through'
  },
  newLine: { fontFamily: face.strong, fontSize: stageFont.diff, lineHeight: stageLeading.diff, color: color.bright },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' }
});
