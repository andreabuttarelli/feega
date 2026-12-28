import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import type { Picture, Pictures as Both } from '../transport/types';
import { color, face, font, leading, radius, space } from '../theme';
import { Load } from './use-load';
import { usePictures, type Shots } from './use-pictures';

const PANEL_ASPECT = 390 / 600;
const MAKING = 'Making the pictures';

function Panel({ label, picture }: { label: string; picture: Picture | null }) {
  return (
    <View style={styles.panel}>
      <View style={styles.shot}>
        {picture === null ? <ActivityIndicator color={color.text3} /> : null}
        {picture && 'uri' in picture ? <Image source={{ uri: picture.uri }} style={styles.image} resizeMode="cover" accessibilityLabel={`${label} picture`} /> : null}
        {picture && 'reason' in picture ? <Text style={styles.reason}>{picture.reason}</Text> : null}
      </View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const pairOf = (shots: Shots): Both | null => {
  if (shots.state === Load.Loading) {
    return null;
  }

  return shots.state === Load.Ready ? shots.pictures : { before: { reason: shots.reason }, after: { reason: shots.reason } };
};

export function PicturePair({ shots }: { shots: Shots }) {
  const pair = pairOf(shots);

  return (
    <View style={styles.pair} accessibilityLabel={pair ? 'Before and after' : MAKING}>
      <Panel label="Before" picture={pair?.before ?? null} />
      <Panel label="After" picture={pair?.after ?? null} />
    </View>
  );
}

export function Pictures({ id }: { id: string }) {
  const { shots } = usePictures(id);

  return <PicturePair shots={shots} />;
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: space.s2 },
  panel: { flex: 1, gap: space.s1 },
  shot: { aspectRatio: PANEL_ASPECT, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: color.divider, borderRadius: radius.lg, backgroundColor: color.panel },
  image: { position: 'absolute', top: 0, left: 0, width: '100%', aspectRatio: 390 / 844 },
  reason: { padding: space.s3, color: color.text3, fontFamily: face.body, fontSize: font.small, lineHeight: leading.s, textAlign: 'center' },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.small, textAlign: 'center' }
});
