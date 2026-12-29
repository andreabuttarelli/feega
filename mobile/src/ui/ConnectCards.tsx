import { router } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';
import { NOT_SIGNED_IN_APPS } from '../apps';
import type { ConnectAction } from '../transport/types';
import { TAP, color, face, radius, space, type } from '../theme';
import { Button, ButtonLook } from './Button';
import { useApps } from './use-apps';

const LOGO = 36;

export function ConnectCards({ apps }: { apps: ConnectAction[] }) {
  const { list, note, busy, connect } = useApps();
  const signedOut = note === NOT_SIGNED_IN_APPS;

  return (
    <View style={styles.cards}>
      {apps.map((asked) => {
        const app = list?.toolkits.find((one) => one.slug === asked.toolkit);

        return (
          <View key={asked.toolkit} style={styles.card}>
            {app?.logo ? <Image source={{ uri: app.logo }} style={styles.logo} /> : <View style={styles.logo} />}
            <Text style={styles.name}>{app?.name ?? asked.label}</Text>
            {app?.connected ? (
              <Text style={styles.on}>Connected</Text>
            ) : (
              <Button label={busy === asked.toolkit ? '...' : signedOut ? 'Sign in' : 'Connect'} look={ButtonLook.Primary} disabled={!signedOut && !app} onPress={() => (signedOut ? router.push('/login') : void (app && connect(app)))} />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { gap: space.s2 },
  card: { minHeight: TAP + space.s4, flexDirection: 'row', alignItems: 'center', gap: space.s3, padding: space.s3, borderRadius: radius.lg, backgroundColor: color.card },
  logo: { width: LOGO, height: LOGO, borderRadius: radius.lg, backgroundColor: color.tile },
  name: { ...type.body, flex: 1, minWidth: 0, color: color.bright },
  on: { ...type.small, fontFamily: face.strong, color: color.text2 }
});
