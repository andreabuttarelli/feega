import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { AppRow } from '../apps';
import { TAP, color, face, radius, space, type } from '../theme';

const LOGO = 40;
const PILL_HEIGHT = 36;
const HIT = (TAP - PILL_HEIGHT) / 2;
const DIMMED = 0.5;

export enum Offer {
  Connect = 'connect',
  Nothing = 'nothing'
}

type Props = { app: AppRow; offer: Offer; busy: boolean; onConnect: () => void };

function Logo({ app }: { app: AppRow }) {
  const [broken, setBroken] = useState(false);

  if (!app.logo || broken) {
    return (
      <View style={[styles.logo, styles.letter]}>
        <Text style={styles.initial}>{app.name.charAt(0).toUpperCase()}</Text>
      </View>
    );
  }

  return <Image source={{ uri: app.logo }} style={styles.logo} onError={() => setBroken(true)} accessibilityIgnoresInvertColors />;
}

export function AppRowItem({ app, offer, busy, onConnect }: Props) {
  return (
    <View style={styles.row}>
      <Logo app={app} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>{app.name}</Text>
        <Text style={styles.about} numberOfLines={2}>{app.description}</Text>
      </View>
      {app.connected ? (
        <View style={[styles.pill, styles.dim]} accessibilityLabel={`${app.name} is connected`}>
          <Text style={styles.pillText}>Connected</Text>
        </View>
      ) : offer === Offer.Connect ? (
        <Pressable style={styles.pill} hitSlop={HIT} onPress={onConnect} accessibilityRole="button" accessibilityLabel={`Connect ${app.name}`}>
          <Text style={styles.pillText}>{busy ? '...' : 'Connect'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s4, minHeight: TAP + space.s8, paddingVertical: space.s3 },
  logo: { width: LOGO, height: LOGO, borderRadius: radius.lg, backgroundColor: color.tile },
  letter: { alignItems: 'center', justifyContent: 'center' },
  initial: { ...type.label, color: color.text2 },
  text: { flex: 1, minWidth: 0, gap: space.s1 },
  name: { ...type.body, fontFamily: face.strong, color: color.bright },
  about: { ...type.small, color: color.text2 },
  pill: { height: PILL_HEIGHT, minWidth: 72, paddingHorizontal: space.s4, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.tile },
  dim: { opacity: DIMMED },
  pillText: { ...type.label, color: color.bright }
});
