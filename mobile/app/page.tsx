import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openedPage } from '../src/state/open-page';
import { color, font, space } from '../src/theme';
import { PageFrame } from '../src/ui/PageFrame';

export default function FullPage() {
  const { url, title } = openedPage();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <View style={[styles.bar, { paddingTop: insets.top + space.s2 }]}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={color.text} />
        </Pressable>
      </View>
      <View style={styles.page}>
        <PageFrame url={url} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.backdrop },
  page: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.s4, paddingBottom: space.s3, backgroundColor: color.panel },
  title: { color: color.text, fontSize: font.body, fontWeight: '600', flex: 1 }
});
