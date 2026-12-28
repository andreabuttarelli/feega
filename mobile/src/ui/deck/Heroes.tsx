import { ArrowDown, Crosshair } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Picture } from '../../transport/types';
import { color, face, space } from '../../theme';
import type { Look } from '../../state/project-face';
import { ProjectFace } from '../ProjectFace';
import { Load } from '../use-load';
import { BLUE, ORANGE } from './Answer';
import { PixelField } from './PixelField';
import type { Size } from './types';

export type PictureShots = { state: Load.Loading } | { state: Load.Ready; pictures: { before: Picture; after: Picture } } | { state: Load.Failed; reason: string };

export const BASE_CLEAR = 56;
const PHONE_ASPECT = 390 / 844;
const FIELD_CELL = 12;
const FIELD_BLUR = 3;
const DIVIDER = 2;
const HANDLE = 40;
const CHIP_FONT = 12;
const DIM = 'rgba(8,8,8,0.74)';

export type Crop = { zoom: number; focusY: number };

export function cropOf(size: Size, crop: Crop): { width: number; height: number; left: number; top: number } {
  const width = size.width * crop.zoom;
  const height = width / PHONE_ASPECT;

  return { width, height, left: -(width - size.width) / 2, top: Math.min(0, Math.max(size.height - height, size.height / 2 - crop.focusY * height)) };
}

export function boxIn(size: Size, crop: Crop, page: SpotBox): SpotBox {
  const placed = cropOf(size, crop);

  return { x: (placed.left + page.x * placed.width) / size.width, y: (placed.top + page.y * placed.height) / size.height, w: (page.w * placed.width) / size.width, h: (page.h * placed.height) / size.height };
}

function Shot({ picture, size, crop }: { picture: Picture; size: Size; crop: Crop }) {
  if (!('uri' in picture)) {
    return (
      <View style={[styles.missing, size]}>
        <Text style={styles.note}>{picture.reason}</Text>
      </View>
    );
  }

  return <Image source={{ uri: picture.uri }} resizeMode="stretch" style={{ position: 'absolute', ...cropOf(size, crop) }} />;
}

function Chip({ text }: { text: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText}>{text}</Text>
    </View>
  );
}

function Waiting({ colors, size, children }: { colors: readonly string[]; size: Size; children: ReactNode }) {
  return (
    <View style={[styles.centre, size]}>
      <View style={StyleSheet.absoluteFill}>
        <PixelField colors={colors} width={size.width} height={size.height} cellPx={FIELD_CELL} blurPx={FIELD_BLUR} />
      </View>
      <View style={styles.waiting}>{children}</View>
    </View>
  );
}

type PageProps = { shots: PictureShots; colors: readonly string[]; size: Size; clear: number; crop: { before: Crop; after: Crop }; split?: number; onOpen: () => void; onRetry: () => void };

export function PageHero({ shots, colors, size, clear, crop, split = 0.32, onOpen, onRetry }: PageProps) {
  if (shots.state === Load.Loading) {
    return (
      <Waiting colors={colors} size={size}>
        <Text style={styles.waitText}>Taking the pictures of the page</Text>
      </Waiting>
    );
  }

  if (shots.state === Load.Failed) {
    return (
      <Waiting colors={colors} size={size}>
        <Text style={styles.waitText}>{shots.reason}</Text>
        <Pressable style={styles.retry} onPress={onRetry} accessibilityRole="button" accessibilityLabel="Try again">
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </Waiting>
    );
  }

  const pad = Math.max(0, clear - BASE_CLEAR);
  const seam = pad + Math.round((size.height - pad) * split);
  const above = { width: size.width, height: seam - pad };
  const below = { width: size.width, height: size.height - seam };

  return (
    <Pressable style={size} onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open before and after full screen">
      <View style={[styles.stage, size]}>
        <View style={[styles.strip, above, { top: pad }]}>
          <Shot picture={shots.pictures.before} size={above} crop={crop.before} />
          <View style={styles.faded} />
        </View>
        <View style={[styles.strip, below, { top: seam }]}>
          <Shot picture={shots.pictures.after} size={below} crop={crop.after} />
        </View>
        <View style={[styles.seam, { top: seam - DIVIDER / 2 }]} />
        <View style={[styles.handle, { top: seam - HANDLE / 2 }]}>
          <ArrowDown size={20} color={color.primaryInk} strokeWidth={2.6} />
        </View>
        <View style={[styles.tag, { top: clear + 2, left: space.s4 }]}>
          <Chip text="Before" />
        </View>
        <View style={[styles.tag, { top: seam + space.s3, left: space.s4 }]}>
          <Chip text="After" />
        </View>
      </View>
    </Pressable>
  );
}

type SpotBox = { x: number; y: number; w: number; h: number };

type SpotProps = { picture: Picture; box: SpotBox; note: string; size: Size; crop: Crop };

export function SpotHero({ picture, box, note, size, crop }: SpotProps) {
  const left = box.x * size.width;
  const top = box.y * size.height;
  const width = box.w * size.width;
  const height = box.h * size.height;

  return (
    <View style={[styles.stage, size]}>
      <Shot picture={picture} size={size} crop={crop} />
      <View style={[styles.dim, { left: 0, right: 0, top: 0, height: top }]} />
      <View style={[styles.dim, { left: 0, right: 0, top: top + height, bottom: 0 }]} />
      <View style={[styles.dim, { left: 0, width: left, top, height }]} />
      <View style={[styles.dim, { left: left + width, right: 0, top, height }]} />
      <View style={[styles.spot, { left, top, width, height }]} />
      <View style={[styles.callout, { left: Math.max(space.s4, left - space.s4), top: top + height + space.s3 }]}>
        <Crosshair size={16} color="#ff8a3d" strokeWidth={2.4} />
        <Text style={styles.calloutText}>{note}</Text>
      </View>
    </View>
  );
}

export type Letter = { to: string; subject: string; lines: string[] };

const ENVELOPE_SHARE = 0.34;
const LETTER_SHARE = 0.78;
const LETTER_TILT = -3;

export function LetterHero({ letter, colors, size }: { letter: Letter; colors: readonly string[]; size: Size }) {
  const envelope = { width: size.width * 0.9, height: size.height * ENVELOPE_SHARE };
  const paper = { width: size.width * LETTER_SHARE };

  return (
    <View style={[styles.stage, size]}>
      <View style={StyleSheet.absoluteFill}>
        <PixelField colors={colors} width={size.width} height={size.height} cellPx={FIELD_CELL} blurPx={FIELD_BLUR} />
      </View>
      <View style={[styles.paper, paper, { top: size.height * 0.09, left: (size.width - paper.width) / 2, transform: [{ rotate: `${LETTER_TILT}deg` }] }]}>
        <Text style={styles.to}>To {letter.to}</Text>
        <Text style={styles.subject} numberOfLines={2}>{letter.subject}</Text>
        {letter.lines.map((line) => (
          <Text key={line} style={styles.lineText}>{line}</Text>
        ))}
      </View>
      <Svg width={envelope.width} height={envelope.height} style={{ position: 'absolute', left: (size.width - envelope.width) / 2, bottom: size.height * 0.14 }}>
        <Path d={`M0 0 L${envelope.width / 2} ${envelope.height * 0.62} L0 ${envelope.height} Z`} fill="#26130a" stroke="#ff5100" strokeOpacity={0.5} strokeWidth={1} />
        <Path d={`M${envelope.width} 0 L${envelope.width / 2} ${envelope.height * 0.62} L${envelope.width} ${envelope.height} Z`} fill="#26130a" stroke="#ff5100" strokeOpacity={0.5} strokeWidth={1} />
        <Path d={`M0 ${envelope.height} L${envelope.width / 2} ${envelope.height * 0.62} L${envelope.width} ${envelope.height} Z`} fill="#170b05" stroke="#ff5100" strokeOpacity={0.5} strokeWidth={1} />
      </Svg>
    </View>
  );
}

export function FallbackHero({ look, colors, size }: { look: Look; colors: readonly string[]; size: Size }) {
  return (
    <View style={[styles.centre, size]}>
      <View style={StyleSheet.absoluteFill}>
        <PixelField colors={colors} width={size.width} height={size.height} cellPx={FIELD_CELL} blurPx={FIELD_BLUE_BLUR} />
      </View>
      <ProjectFace look={look} size={FALLBACK_FACE} />
    </View>
  );
}

const FIELD_BLUE_BLUR = 2;
const FALLBACK_FACE = 190;

const styles = StyleSheet.create({
  stage: { overflow: 'hidden', backgroundColor: '#0a0a0a' },
  centre: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0a0a0a' },
  waiting: { alignItems: 'center', gap: space.s4, paddingHorizontal: space.gutter * 2 },
  waitText: { fontFamily: face.body, fontSize: 15, lineHeight: 21, color: color.bright, textAlign: 'center' },
  retry: { minHeight: 44, paddingHorizontal: space.s6, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 1.5, borderColor: color.bright },
  retryText: { fontFamily: face.strong, fontSize: 15, color: color.bright },
  missing: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#111111', padding: space.s4 },
  note: { fontFamily: face.body, fontSize: 14, color: color.text2 },
  strip: { position: 'absolute', left: 0, overflow: 'hidden' },
  faded: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,8,8,0.38)' },
  seam: { position: 'absolute', left: 0, right: 0, height: DIVIDER, backgroundColor: color.bright },
  handle: { position: 'absolute', right: space.s4, width: HANDLE, height: HANDLE, borderRadius: HANDLE / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: ORANGE },
  tag: { position: 'absolute' },
  chip: { paddingHorizontal: 10, height: 24, justifyContent: 'center', borderRadius: 12, backgroundColor: 'rgba(8,8,8,0.78)' },
  chipText: { fontFamily: face.strong, fontSize: CHIP_FONT, color: color.bright },
  dim: { position: 'absolute', backgroundColor: DIM },
  spot: { position: 'absolute', borderRadius: 12, borderWidth: 2.5, borderColor: ORANGE, shadowColor: ORANGE, shadowOpacity: 0.9, shadowRadius: 22, shadowOffset: { width: 0, height: 0 } },
  callout: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: space.s2, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(8,8,8,0.86)' },
  calloutText: { fontFamily: face.strong, fontSize: 13, color: color.bright },
  paper: { position: 'absolute', gap: space.s2, padding: space.s4, borderRadius: 10, backgroundColor: '#1b1612', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  to: { fontFamily: face.body, fontSize: 12, color: color.text2 },
  subject: { fontFamily: face.strong, fontSize: 18, lineHeight: 23, color: color.bright, marginBottom: space.s1 },
  lineText: { fontFamily: face.body, fontSize: 14, lineHeight: 20, color: '#d9d2c7' }
});
