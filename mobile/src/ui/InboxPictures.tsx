import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { PictureSlot, PicturesKind, Side, picturesKindOf } from '../../../packages/swipe-model/src';
import { Feel, feel } from '../haptics';
import { openPage } from '../state/open-page';
import { TAP, color, face, radius, space, type } from '../theme';
import type { Picture, Proposal } from '../transport/types';
import { BeforeAfter } from './BeforeAfter';
import { PageFailed } from './PageFailed';
import { PageFrame } from './PageFrame';
import { Load } from './use-load';
import { usePictures } from './use-pictures';

const FRAME_HEIGHT = 240;
const PHONE_WIDTH = 430;
const SWITCH_HEIGHT = 36;
const SWITCH_WIDTH = 72;

const slotOf = (picture: Picture): PictureSlot => ('uri' in picture ? PictureSlot.Ready : PictureSlot.Missing);

function NowNewToggle({ side, onPick }: { side: Side; onPick: (next: Side) => void }) {
  const choose = (next: Side) => {
    feel(Feel.Select);
    onPick(next);
  };

  return (
    <View style={styles.toggle} accessibilityRole="tablist">
      <Pressable
        style={[styles.toggleItem, side === Side.Now && styles.toggleActive]}
        onPress={() => choose(Side.Now)}
        accessibilityRole="tab"
        accessibilityState={{ selected: side === Side.Now }}
        accessibilityLabel="Show before"
      >
        <Text style={[styles.toggleText, side === Side.Now && styles.toggleTextActive]}>Before</Text>
      </Pressable>
      <Pressable
        style={[styles.toggleItem, side === Side.New && styles.toggleActive]}
        onPress={() => choose(Side.New)}
        accessibilityRole="tab"
        accessibilityState={{ selected: side === Side.New }}
        accessibilityLabel="Show after"
      >
        <Text style={[styles.toggleText, side === Side.New && styles.toggleTextActive]}>After</Text>
      </Pressable>
    </View>
  );
}

function UrlPreview({ beforeUrl, afterUrl, title }: { beforeUrl: string; afterUrl: string; title: string }) {
  const hasBefore = beforeUrl !== '';
  const [side, setSide] = useState(Side.New);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const activeUrl = hasBefore && side === Side.Now ? beforeUrl : afterUrl;
  const scale = width > 0 ? width / PHONE_WIDTH : 0;
  const pageHeight = scale > 0 ? FRAME_HEIGHT / scale : 0;

  const measure = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.frame}
        onLayout={measure}
        onPress={() => openPage({ url: activeUrl, title })}
        accessibilityRole="button"
        accessibilityLabel={`Open ${title} preview`}
      >
        {scale > 0 && pageHeight > 0 ? (
          <View pointerEvents="none" style={{ width: PHONE_WIDTH, height: pageHeight, transform: [{ scale }], transformOrigin: 'top left' }}>
            <PageFrame url={activeUrl} onFail={() => setFailed(activeUrl)} />
          </View>
        ) : null}
        {failed === activeUrl ? <PageFailed /> : null}
      </Pressable>
      {hasBefore ? <NowNewToggle side={side} onPick={setSide} /> : <Text style={styles.caption}>New page</Text>}
    </View>
  );
}

function ShotPreview({ id, title }: { id: string; title: string }) {
  const { shots, retry } = usePictures(id);
  const [side, setSide] = useState(Side.New);
  const [full, setFull] = useState(false);

  if (shots.state === Load.Loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={color.text3} />
      </View>
    );
  }

  if (shots.state === Load.Failed) {
    return null;
  }

  const { before, after } = shots.pictures;
  const kind = picturesKindOf(slotOf(before), slotOf(after));
  if (kind === PicturesKind.Missing) {
    return null;
  }

  const both = kind === PicturesKind.Both && 'uri' in before && 'uri' in after;
  const shown = both && side === Side.Now ? before : after;
  if (!('uri' in shown)) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.frame}
        onPress={() => setFull(true)}
        accessibilityRole="button"
        accessibilityLabel={both ? 'Open before and after comparison' : 'Open page picture'}
      >
        <Image source={{ uri: shown.uri }} style={styles.image} resizeMode="cover" />
      </Pressable>
      {both ? <NowNewToggle side={side} onPick={setSide} /> : <Text style={styles.caption}>New page</Text>}
      {full ? <BeforeAfter title={title} shots={shots} onRetry={retry} onClose={() => setFull(false)} /> : null}
    </View>
  );
}

export function InboxPictures({ proposal, title }: { proposal: Proposal; title: string }) {
  if (proposal.note !== null) {
    return null;
  }

  if (proposal.afterUrl !== '') {
    return <UrlPreview beforeUrl={proposal.beforeUrl} afterUrl={proposal.afterUrl} title={title} />;
  }

  return <ShotPreview id={proposal.id} title={title} />;
}

const styles = StyleSheet.create({
  wrap: { gap: space.s2 },
  loading: {
    height: FRAME_HEIGHT,
    borderRadius: radius.lg,
    backgroundColor: color.card,
    alignItems: 'center',
    justifyContent: 'center'
  },
  frame: {
    height: FRAME_HEIGHT,
    overflow: 'hidden',
    borderRadius: radius.lg,
    backgroundColor: color.card,
    borderWidth: 1,
    borderColor: color.divider
  },
  image: { width: '100%', height: '100%' },
  toggle: {
    alignSelf: 'center',
    flexDirection: 'row',
    padding: space.s1,
    gap: space.s1,
    borderRadius: radius.full,
    backgroundColor: color.card
  },
  toggleItem: {
    minHeight: SWITCH_HEIGHT,
    minWidth: Math.max(TAP, SWITCH_WIDTH),
    paddingHorizontal: space.s3,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center'
  },
  toggleActive: { backgroundColor: color.tile },
  toggleText: { ...type.small, fontFamily: face.strong, color: color.text3 },
  toggleTextActive: { color: color.bright },
  caption: { ...type.small, color: color.text3, textAlign: 'center' }
});
