import { Image, StyleSheet, Text, View } from 'react-native';
import { face, radius, space } from '../theme';

export enum Version {
  Before = 'before',
  After = 'after'
}

export enum Shelf {
  Shown = 'shown',
  Hidden = 'hidden'
}

const JACKET = require('../../assets/first-run/jacket.webp');

const PRODUCTS = [
  { name: 'Runner 02', photo: require('../../assets/first-run/sneaker.webp') },
  { name: 'Heavy tee', photo: require('../../assets/first-run/tshirt.webp') },
  { name: 'Ambra', photo: require('../../assets/first-run/perfume.webp') }
];

const PLAIN_INK = '#333333';
const PLAIN_LINE = '#e2e2e2';
const PLAIN_LINK = '#2b5fd9';
const PAPER = '#ffffff';
const CREAM = '#f3eee4';
const INK = '#14120f';
const HERO_HEIGHT = 116;
const PHOTO_WIDTH = 156;

function Products({ tile, name }: { tile: object; name: object }) {
  return (
    <View style={styles.products}>
      {PRODUCTS.map((one) => (
        <View key={one.name} style={styles.product}>
          <View style={[styles.tile, tile]}>
            <Image source={one.photo} style={styles.picture} resizeMode="cover" />
          </View>
          <Text style={name} numberOfLines={1}>{one.name}</Text>
        </View>
      ))}
    </View>
  );
}

function Before({ shelf }: { shelf: Shelf }) {
  return (
    <View style={styles.before}>
      <View style={shelf === Shelf.Shown ? styles.intro : styles.alone}>
        <Text style={styles.plainBrand}>NOVE</Text>
        <Text style={styles.plainTitle}>New Collection</Text>
        <Text style={styles.plainLink}>View products</Text>
      </View>
      {shelf === Shelf.Shown ? (
        <View style={styles.shelf}>
          <Products tile={styles.plainTile} name={styles.plainName} />
        </View>
      ) : null}
    </View>
  );
}

function After({ shelf }: { shelf: Shelf }) {
  return (
    <View style={styles.after}>
      <View style={shelf === Shelf.Shown ? styles.hero : styles.heroAlone}>
        <View style={styles.words}>
          <Text style={styles.brand}>nove</Text>
          <Text style={styles.title}>{'colour,\nworn loud.'}</Text>
          <Text style={styles.shop}>Shop autumn</Text>
        </View>
        <View style={styles.photo}>
          <Image source={JACKET} style={styles.portrait} />
        </View>
      </View>
      {shelf === Shelf.Shown ? (
        <View style={styles.shelf}>
          <Text style={styles.newIn}>new in</Text>
          <Products tile={styles.roundTile} name={styles.name} />
        </View>
      ) : null}
    </View>
  );
}

export function NoveSite({ version, shelf }: { version: Version; shelf: Shelf }) {
  return version === Version.Before ? <Before shelf={shelf} /> : <After shelf={shelf} />;
}

const styles = StyleSheet.create({
  before: { flex: 1, backgroundColor: PAPER },
  intro: { height: HERO_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: space.s2 },
  alone: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s2 },
  plainBrand: { color: PLAIN_INK, fontSize: 11, letterSpacing: 2, fontWeight: '700' },
  plainTitle: { color: PLAIN_INK, fontSize: 20 },
  plainLink: { overflow: 'hidden', paddingHorizontal: space.s3, paddingVertical: space.s1, borderWidth: 1, borderColor: PLAIN_LINK, borderRadius: radius.sm, color: PLAIN_LINK, fontSize: 11 },
  plainTile: { borderWidth: 1, borderColor: PLAIN_LINE },
  plainName: { color: PLAIN_INK, fontSize: 10 },
  after: { flex: 1, backgroundColor: CREAM },
  hero: { height: HERO_HEIGHT, overflow: 'hidden', flexDirection: 'row' },
  heroAlone: { flex: 1, overflow: 'hidden', flexDirection: 'row' },
  words: { flex: 1, alignItems: 'flex-start', justifyContent: 'center', gap: space.s1, paddingLeft: space.s4 },
  brand: { color: INK, fontFamily: face.strong, fontSize: 15, letterSpacing: -0.5 },
  title: { color: INK, fontFamily: face.strong, fontSize: 22, lineHeight: 23, letterSpacing: -1.1 },
  shop: { overflow: 'hidden', paddingHorizontal: space.s3, paddingVertical: space.s1, borderRadius: radius.full, color: CREAM, backgroundColor: INK, fontFamily: face.strong, fontSize: 11 },
  photo: { width: PHOTO_WIDTH, overflow: 'hidden' },
  portrait: { width: PHOTO_WIDTH, height: PHOTO_WIDTH * 1.04 },
  picture: { position: 'absolute', width: '100%', height: '100%' },
  shelf: { flex: 1, paddingHorizontal: space.s4, paddingTop: space.s1, paddingBottom: space.s2, gap: space.s1 },
  newIn: { color: INK, fontFamily: face.strong, fontSize: 15, letterSpacing: -0.5 },
  products: { flex: 1, flexDirection: 'row', gap: space.s2 },
  product: { flex: 1, gap: space.s1 },
  tile: { flex: 1, overflow: 'hidden' },
  roundTile: { borderRadius: radius.md },
  name: { color: INK, fontFamily: face.body, fontSize: 10 }
});
