import { PanelTop } from 'lucide-react-native';
import { Image, StyleSheet, View } from 'react-native';
import { color, radius, space } from '../theme';

const WIDTH = 48;
const HEIGHT = 52;
const ICON = 22;
const DOT = 10;

export function PageThumb({ uri, changed }: { uri: string | null; changed: boolean }) {
  return (
    <View style={styles.box}>
      <View style={styles.page}>
        {uri ? <Image source={{ uri }} style={styles.shot} resizeMode="cover" /> : <PanelTop size={ICON} color={color.text2} />}
      </View>
      {changed ? <View style={styles.dot} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: WIDTH, height: HEIGHT },
  page: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: color.lineStrong, backgroundColor: color.card },
  shot: { position: 'absolute', top: 0, left: 0, right: 0, height: '100%' },
  dot: { position: 'absolute', top: -space.s1, right: -space.s1, width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.primary, borderWidth: 2, borderColor: color.panel }
});
