import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Column } from '../layout';
import { color, space, type } from '../theme';
import { Wordmark } from './Brand';
import { Centered } from './Centered';
import { Body, Screen } from './kit/Screen';

export enum ArtFit {
  Hug = 'hug',
  Fill = 'fill'
}

type Props = { title: string; note?: string; art?: ReactNode; fit?: ArtFit; actions?: ReactNode[]; children: ReactNode };

export function Stage({ title, note, art, fit = ArtFit.Hug, actions, children }: Props) {
  const { bottom } = useSafeAreaInsets();

  return (
    <Screen center={<Wordmark />} actions={actions} body={Body.Fixed}>
      <Centered width={Column.Form}>
        <ScrollView style={styles.fill} contentContainerStyle={[styles.content, { paddingBottom: Math.max(bottom, space.s4) }]} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <View style={fit === ArtFit.Fill && styles.fill}>{art}</View>
            <View style={styles.copy}>
              <Text style={styles.title}>{title}</Text>
              {note ? <Text style={styles.note}>{note}</Text> : null}
            </View>
          </View>
          <View style={styles.actions}>{children}</View>
        </ScrollView>
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: space.gutter, gap: space.s4 },
  hero: { flexGrow: 1, justifyContent: 'center', gap: space.s4 },
  copy: { gap: space.s2 },
  title: { ...type.large, textAlign: 'center' },
  note: { ...type.body, color: color.text2, textAlign: 'center' },
  actions: { gap: space.s2 }
});
