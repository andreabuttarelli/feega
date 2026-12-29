import { Image, StyleSheet, View } from 'react-native';
import { color, radius, space } from '../theme';

const WIDTH = 36;
const HEIGHT = 40;
const DOT = 10;

export function PageThumb({ uri, changed, onBroken }: { uri: string; changed: boolean; onBroken: () => void }) {
  return (
    <View style={styles.box}>
      <View style={styles.page}>
        <Image source={{ uri }} style={styles.shot} resizeMode="cover" onError={onBroken} />
      </View>
      {changed ? <View style={styles.dot} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: WIDTH, height: HEIGHT },
  page: { flex: 1, overflow: 'hidden', borderRadius: radius.md, backgroundColor: color.card },
  shot: { position: 'absolute', top: 0, left: 0, right: 0, height: '100%' },
  dot: { position: 'absolute', top: -space.s1, right: -space.s1, width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.primary, borderWidth: 2, borderColor: color.panel }
});
