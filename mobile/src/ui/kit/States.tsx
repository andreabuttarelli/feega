import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, radius, space, type } from '../../theme';
import { Button, ButtonLook } from '../Button';

type EmptyProps = { title: string; note?: string; action?: { label: string; onPress: () => void }; icon?: ReactNode };

export function EmptyState({ title, note, action, icon }: EmptyProps) {
  return (
    <View style={styles.empty}>
      {icon}
      <Text style={type.title}>{title}</Text>
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {action ? <Button label={action.label} look={ButtonLook.Primary} onPress={action.onPress} /> : null}
    </View>
  );
}

export enum BannerTone {
  Info = 'info',
  Warn = 'warn'
}

type BannerProps = { text: string; tone?: BannerTone; action?: { label: string; onPress: () => void }; lead?: ReactNode };

export function Banner({ text, tone = BannerTone.Info, action, lead }: BannerProps) {
  return (
    <View style={[styles.banner, tone === BannerTone.Warn && styles.warn]}>
      {lead}
      <Text style={[type.small, styles.bannerText]} numberOfLines={2}>{text}</Text>
      {action ? (
        <Pressable style={styles.bannerAction} onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label}>
          <Text style={[type.label, styles.bannerLink]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, justifyContent: 'center', gap: space.s3, paddingVertical: space.s12 },
  note: { ...type.body, color: color.text2, marginBottom: space.s3 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP, paddingHorizontal: space.s3, borderRadius: radius.sm, backgroundColor: color.input },
  warn: { backgroundColor: color.statusBg },
  bannerText: { flex: 1, color: color.text2 },
  bannerAction: { minHeight: TAP, justifyContent: 'center' },
  bannerLink: { color: color.primary }
});
