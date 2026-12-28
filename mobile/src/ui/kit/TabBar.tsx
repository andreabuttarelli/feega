import { Layers, MessageSquare } from 'lucide-react-native';
import { createElement, type ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HIDDEN_FROM_READERS } from '../hidden';
import { Feel, feel } from '../../haptics';
import { color, face, radius, space, type } from '../../theme';
import { FeegoEyes } from './FeegoEyes';

const BAR_HEIGHT = 68;
const FEEGO_SIZE = 56;
const ICON = 22;
const BADGE = 18;
const PRESSED_OPACITY = 0.6;
const SIDE = 14;
const FLOOR = 24;
export const FEEGO_BLUE = '#2a5cff';
const BAR_FILL = 'rgba(24,24,24,0.94)';
const BAR_LINE = '#2e2e2e';

const ICONS: Record<string, ComponentType<{ size: number; color: string; strokeWidth: number }>> = {
  index: MessageSquare,
  swipes: Layers
};

const TITLES: Record<string, string> = { index: 'chats', swipes: 'swipes' };

const FEEGO_LABEL = 'Ask Feego';

const labelOf = (name: string, waiting: number): string => (name === 'swipes' && waiting > 0 ? `swipes, ${waiting} waiting` : TITLES[name]);

type Props = { active: string; waiting: number; onPick: (name: string) => void; onFeego: () => void };

const SIDES = ['index', 'swipes'];

export function TabBar({ active, waiting, onPick, onFeego }: Props) {
  const { bottom } = useSafeAreaInsets();
  const [left, right] = SIDES;

  const tab = (name: string) => {
    const tint = active === name ? color.text : color.text3;

    return (
      <Pressable key={name} style={({ pressed }) => [styles.tab, pressed && styles.pressed]} onPress={() => (feel(Feel.Select), onPick(name))} accessibilityRole="tab" accessibilityLabel={labelOf(name, waiting)} accessibilityState={{ selected: active === name }}>
        <View {...HIDDEN_FROM_READERS}>
          {createElement(ICONS[name], { size: ICON, color: tint, strokeWidth: 2 })}
          {name === 'swipes' && waiting > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{waiting}</Text>
            </View>
          ) : null}
        </View>
        <Text style={[type.small, { color: tint }]}>{TITLES[name]}</Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.wrap, { paddingBottom: FLOOR + Math.max(0, bottom - FLOOR) / 2 }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {tab(left)}
        <Pressable style={styles.middle} onPress={() => (feel(Feel.Select), onFeego())} accessibilityRole="button" accessibilityLabel={FEEGO_LABEL}>
          <View style={styles.feego}>
            <FeegoEyes />
          </View>
        </Pressable>
        {tab(right)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: SIDE, backgroundColor: color.panel },
  bar: { height: BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', borderRadius: radius.full, borderWidth: 1, borderColor: BAR_LINE, backgroundColor: BAR_FILL, paddingHorizontal: space.s2 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s1 },
  middle: { width: FEEGO_SIZE + space.s4, alignItems: 'center', justifyContent: 'center' },
  feego: { width: FEEGO_SIZE, height: FEEGO_SIZE, borderRadius: radius.full, backgroundColor: FEEGO_BLUE, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: PRESSED_OPACITY },
  badge: { position: 'absolute', top: -space.s2, right: -space.s3, minWidth: BADGE, height: BADGE, borderRadius: radius.full, paddingHorizontal: space.s1, alignItems: 'center', justifyContent: 'center', backgroundColor: FEEGO_BLUE },
  badgeText: { ...type.small, fontFamily: face.strong, color: color.primaryInk, lineHeight: BADGE }
});
