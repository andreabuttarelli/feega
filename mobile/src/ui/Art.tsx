import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, space, type } from '../theme';
import { PixelBox } from './pixel/PixelBox';

export function Art({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <View style={styles.art}>
      <PixelBox />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.line}>{line}</Text>
      <View style={styles.buttons}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.gutter, paddingBottom: space.s8 },
  title: { ...type.large, textAlign: 'center', marginTop: space.s4 },
  line: { ...type.body, color: color.text3, textAlign: 'center', marginTop: space.s3 },
  buttons: { alignSelf: 'stretch', gap: space.s3, marginTop: space.s6 }
});
