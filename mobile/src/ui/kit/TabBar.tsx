import { Layers, MessagesSquare, Folder } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feel, feel } from '../../haptics';
import { color, radius, space, type } from '../../theme';

const BAR_HEIGHT = 56;
const ICON = 22;
const BADGE = 18;
const PRESSED_OPACITY = 0.6;

const ICONS: Record<string, ComponentType<{ size: number; color: string; strokeWidth: number }>> = {
  index: MessagesSquare,
  swipes: Layers,
  projects: Folder
};

const TITLES: Record<string, string> = { index: 'Chats', swipes: 'Swipes', projects: 'Projects' };

const labelOf = (name: string, waiting: number): string => (name === 'swipes' && waiting > 0 ? `${TITLES[name]}, ${waiting} waiting` : TITLES[name]);

type Props = { routes: { key: string; name: string }[]; index: number; onPick: (key: string) => void; waiting: number };

export function TabBar({ routes, index, onPick, waiting }: Props) {
  const { bottom } = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { height: BAR_HEIGHT + bottom, paddingBottom: bottom }]} accessibilityRole="tablist">
      {routes.map((route, at) => {
        const active = index === at;
        const Icon = ICONS[route.name];
        const tint = active ? color.text : color.text3;

        return (
          <Pressable
            key={route.key}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            onPress={() => (feel(Feel.Select), onPick(route.key))}
            accessibilityRole="tab"
            accessibilityLabel={labelOf(route.name, waiting)}
            accessibilityState={{ selected: active }}
          >
            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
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
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: color.panel, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.divider },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s1 },
  pressed: { opacity: PRESSED_OPACITY },
  badge: { position: 'absolute', top: -space.s1, right: -space.s3, minWidth: BADGE, height: BADGE, borderRadius: radius.full, paddingHorizontal: space.s1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.online },
  badgeText: { ...type.small, color: color.primaryInk, lineHeight: BADGE }
});
