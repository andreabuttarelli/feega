import { Image, StyleSheet, Text, View } from 'react-native';
import { face, radius, space } from '../theme';

export enum Version {
  Before = 'before',
  After = 'after'
}

const JACKET = require('../../assets/first-run/jacket.webp');

const PLAIN_INK = '#333333';
const PLAIN_LINK = '#2b5fd9';
const PAPER = '#ffffff';
const CREAM = '#f3eee4';
const INK = '#14120f';

function Before() {
  return (
    <View style={styles.before}>
      <Text style={styles.plainBrand}>NOVE</Text>
      <Text style={styles.plainTitle}>New Collection</Text>
      <Text style={styles.plainLink}>View products</Text>
    </View>
  );
}

function After() {
  return (
    <View style={styles.after}>
      <View style={styles.words}>
        <Text style={styles.brand}>nove</Text>
        <Text style={styles.title}>{'colour,\nworn loud.'}</Text>
        <Text style={styles.shop}>Shop autumn</Text>
      </View>
      <View style={styles.photo}>
        <Image source={JACKET} style={styles.picture} resizeMode="cover" />
      </View>
    </View>
  );
}

export function NoveSite({ version }: { version: Version }) {
  return version === Version.Before ? <Before /> : <After />;
}

const styles = StyleSheet.create({
  before: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s2, backgroundColor: PAPER },
  plainBrand: { color: PLAIN_INK, fontSize: 11, letterSpacing: 2, fontWeight: '700' },
  plainTitle: { color: PLAIN_INK, fontSize: 20 },
  plainLink: { overflow: 'hidden', paddingHorizontal: space.s3, paddingVertical: space.s1, borderWidth: 1, borderColor: PLAIN_LINK, borderRadius: radius.sm, color: PLAIN_LINK, fontSize: 11 },
  after: { flex: 1, flexDirection: 'row', backgroundColor: CREAM },
  words: { flex: 1, alignItems: 'flex-start', justifyContent: 'center', gap: space.s2, paddingLeft: space.s4 },
  brand: { color: INK, fontFamily: face.strong, fontSize: 15, letterSpacing: -0.5 },
  title: { color: INK, fontFamily: face.strong, fontSize: 24, lineHeight: 25, letterSpacing: -1.2 },
  shop: { overflow: 'hidden', paddingHorizontal: space.s3, paddingVertical: space.s1, borderRadius: radius.full, color: CREAM, backgroundColor: INK, fontFamily: face.strong, fontSize: 11 },
  photo: { width: '46%' },
  picture: { position: 'absolute', width: '100%', height: '100%' }
});
