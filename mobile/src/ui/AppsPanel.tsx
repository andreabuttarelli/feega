import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppCategory, NOT_SIGNED_IN_APPS, connectedFirst, filterApps } from '../apps';
import { TAP, color, face, radius, space, type } from '../theme';
import { Button, ButtonLook } from './Button';
import { SearchField } from './kit/Inputs';
import { EmptyState } from './kit/States';
import { useApps } from './use-apps';

const LOGO = 36;
const CATEGORIES = Object.values(AppCategory);

type Props = { onSignIn: () => void };

export function AppsPanel({ onSignIn }: Props) {
  const { list, note, busy, load, connect } = useApps();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(AppCategory.All);
  const shown = useMemo(() => connectedFirst(filterApps(list?.toolkits ?? [], search, category)), [list, search, category]);

  if (note === NOT_SIGNED_IN_APPS) {
    return <EmptyState title="Sign in to connect apps" action={{ label: 'Sign in', onPress: onSignIn }} />;
  }

  return (
    <>
      <View style={styles.tools}>
        <SearchField value={search} onChange={setSearch} placeholder="Search apps" />
        <View style={styles.chips}>
          {CATEGORIES.map((one) => (
            <Pressable key={one} style={[styles.chip, category === one && styles.chipOn]} onPress={() => setCategory(one)} accessibilityRole="button" accessibilityState={{ selected: category === one }}>
              <Text style={[styles.chipText, category === one && styles.chipTextOn]}>{one}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {note ? <EmptyState title="Could not load apps" note={note} action={{ label: 'Try again', onPress: () => void load() }} /> : null}
      {list && !list.canManage ? <Text style={styles.hint}>Only team owners and admins can connect apps.</Text> : null}
      {shown.map((app) => (
        <Pressable key={app.slug} style={styles.row} onPress={() => void connect(app)} accessibilityRole="button" accessibilityLabel={`${app.name}, ${app.connected ? 'connected' : 'not connected'}`}>
          {app.logo ? <Image source={{ uri: app.logo }} style={styles.logo} /> : <View style={styles.logo} />}
          <View style={styles.text}>
            <Text style={styles.name}>{app.name}</Text>
            <Text style={styles.about} numberOfLines={1}>{app.description}</Text>
          </View>
          {app.connected ? <Text style={styles.on}>Connected</Text> : <Button label={busy === app.slug ? '...' : 'Connect'} look={ButtonLook.Primary} onPress={() => void connect(app)} />}
        </Pressable>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  tools: { gap: space.s3, marginBottom: space.s3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  chip: { minHeight: 32, paddingHorizontal: space.s3, justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  chipOn: { backgroundColor: color.feego },
  chipText: { ...type.small, color: color.text2, textTransform: 'capitalize' },
  chipTextOn: { color: color.primaryInk },
  hint: { ...type.small, color: color.text3, marginBottom: space.s2 },
  row: { minHeight: TAP + space.s4, flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingVertical: space.s2 },
  logo: { width: LOGO, height: LOGO, borderRadius: radius.lg, backgroundColor: color.tile },
  text: { flex: 1, minWidth: 0 },
  name: { ...type.body, color: color.bright },
  about: { ...type.small, color: color.text3 },
  on: { ...type.small, fontFamily: face.strong, color: color.text2 }
});
