import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { useTransport } from '../transport/context';
import type { Picture, Pictures as Both } from '../transport/types';
import { color, face, font, leading, radius, space } from '../theme';

const PANEL_ASPECT = 390 / 600;
const MAKING = 'Making the pictures';

const asked = new Map<string, Promise<Both>>();

enum Phase {
  Making = 'making',
  Done = 'done'
}

type Shown = { phase: Phase.Making } | { phase: Phase.Done; pictures: Both };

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

export function Pictures({ id }: { id: string }) {
  const transport = useTransport();
  const [shown, setShown] = useState<Shown>({ phase: Phase.Making });

  useEffect(() => {
    let current = true;
    const known = asked.get(id) ?? transport.pictures(id);
    asked.set(id, known);
    known.then(
      (pictures) => current && setShown({ phase: Phase.Done, pictures }),
      (error: Error) => {
        asked.delete(id);
        const reason = { reason: error.message };
        current && setShown({ phase: Phase.Done, pictures: { before: reason, after: reason } });
      }
    );
    setShown({ phase: Phase.Making });

    return () => {
      current = false;
    };
  }, [transport, id]);

  const done = shown.phase === Phase.Done;

  return (
    <View style={styles.pair} accessibilityLabel={done ? 'Before and after' : MAKING}>
      <Panel label="Before" picture={done ? shown.pictures.before : null} />
      <Panel label="After" picture={done ? shown.pictures.after : null} />
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: space.s2 },
  panel: { flex: 1, gap: space.s1 },
  shot: { aspectRatio: PANEL_ASPECT, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: color.divider, borderRadius: radius.lg, backgroundColor: color.panel },
  image: { position: 'absolute', top: 0, left: 0, width: '100%', aspectRatio: 390 / 844 },
  reason: { padding: space.s3, color: color.text3, fontFamily: face.body, fontSize: font.small, lineHeight: leading.s, textAlign: 'center' },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.small, textAlign: 'center' }
});
