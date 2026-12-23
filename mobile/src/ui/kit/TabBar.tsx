import { LayoutGrid, Layers } from 'lucide-react-native';
import type { ComponentType } from 'react';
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
const FEEGO_BLUE = '#2a5cff';
const BAR_FILL = 'rgba(24,24,24,0.94)';
const BAR_LINE = '#2e2e2e';
const FEEGO_ROUTE = 'index';

const ICONS: Record<string, ComponentType<{ size: number; color: string; strokeWidth: number }>> = {
  swipes: Layers,
  projects: LayoutGrid
};

const TITLES: Record<string, string> = { index: 'Feego', swipes: 'swipes', projects: 'projects' };

const labelOf = (name: string, waiting: number): string => (name === 'swipes' && waiting > 0 ? `swipes, ${waiting} waiting` : TITLES[name]);

type Props = { routes: { key: string; name: string }[]; index: number; onPick: (key: string) => void; waiting: number };

export function TabBar({ routes, index, onPick, waiting }: Props) {
  const { bottom } = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { paddingBottom: FLOOR + Math.max(0, bottom - FLOOR) / 2 }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {routes.map((route, at) => {
          const active = index === at;
          const Icon = ICONS[route.name];
          const tint = active ? color.text : color.text3;
          const press = () => (feel(Feel.Select), onPick(route.key));

          if (route.name === FEEGO_ROUTE) {
            return (
              <Pressable key={route.key} style={styles.middle} onPress={press} accessibilityRole="tab" accessibilityLabel={labelOf(route.name, waiting)} accessibilityState={{ selected: active }}>
                <View style={styles.feego}>
                  <FeegoEyes />
                </View>
              </Pressable>
            );
          }

          return (
            <Pressable key={route.key} style={({ pressed }) => [styles.tab, pressed && styles.pressed]} onPress={press} accessibilityRole="tab" accessibilityLabel={labelOf(route.name, waiting)} accessibilityState={{ selected: active }}>
              <View {...HIDDEN_FROM_READERS}>
                <Icon size={ICON} color={tint} strokeWidth={2} />
                {route.name === 'swipes' && waiting > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{waiting}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[type.small, { color: tint }]}>{TITLES[route.name]}</Text>
            </Pressable>
          );
        })}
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
