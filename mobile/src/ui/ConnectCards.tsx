import { router } from 'expo-router';
import { BadgeCheck, Check } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { NOT_SIGNED_IN_APPS } from '../apps';
import { rowsOf, type CardRow } from '../state/connect-cards';
import type { ConnectAction } from '../transport/types';
import { color, face, font, space, type } from '../theme';
import { AppLogo } from './AppLogo';
import { Button, ButtonLook, ButtonSize } from './Button';
import { useApps } from './use-apps';

const ROW_HEIGHT = 64;
const GROUP_RADIUS = 20;
const BADGE = 14;
const CHECK = 16;

export function ConnectCards({ apps }: { apps: ConnectAction[] }) {
  const { list, note, busy, connect } = useApps();
  const signedOut = note === NOT_SIGNED_IN_APPS;

  const open = (row: CardRow) => {
    const app = list?.toolkits.find((one) => one.slug === row.toolkit);

    return signedOut ? router.push('/login') : void (app && connect(app));
  };

  return (
    <View style={styles.group}>
      {rowsOf(apps, list?.toolkits).map((row, at) => (
        <View key={row.toolkit} style={[styles.row, at > 0 && styles.divided]}>
          <AppLogo url={row.logo} name={row.name} />
          <View style={styles.title}>
            <Text style={styles.name} numberOfLines={1}>{row.name}</Text>
            <View style={styles.badge}>
              <BadgeCheck size={BADGE} color={color.feego} />
            </View>
          </View>
          {row.connected ? (
            <View style={styles.done}>
              <Check size={CHECK} color={color.text2} />
              <Text style={styles.on}>Connected</Text>
            </View>
          ) : (
            <Button label={busy === row.toolkit ? '...' : signedOut ? 'Sign in' : 'Connect'} look={ButtonLook.Light} size={ButtonSize.Small} disabled={!signedOut && !row.known} onPress={() => open(row)} />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: GROUP_RADIUS, borderWidth: 1, borderColor: color.divider, backgroundColor: color.card, paddingHorizontal: space.s3 },
  row: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.divider },
  title: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.s1 },
  name: { ...type.body, flexShrink: 1, fontSize: font.body, color: color.bright },
  badge: { flexShrink: 0 },
  done: { flexDirection: 'row', alignItems: 'center', gap: space.s1 },
  on: { ...type.label, fontFamily: face.body, color: color.text2 }
});
