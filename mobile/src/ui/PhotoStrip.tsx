import { X } from 'lucide-react-native';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Photo } from '../state/photos';
import { color, face, font, leading, radius, space } from '../theme';

const TILE = 72;
const REMOVE_TAP = 44;
const REMOVE_DOT = 22;
const REACH = 10;

type Props = { photos: Photo[]; preparing: number; notice: string | null; onOpen: (at: number) => void; onRemove: (id: string) => void };

export function PhotoStrip({ photos, preparing, notice, onOpen, onRemove }: Props) {
  if (photos.length === 0 && preparing === 0 && notice === null) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {(photos.length > 0 || preparing > 0) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
          {photos.map((photo, at) => (
            <View key={photo.id} style={styles.tile}>
              <Pressable style={styles.look} onPress={() => onOpen(at)} accessibilityRole="button" accessibilityLabel={`Look at picture ${at + 1}`}>
                <Image source={{ uri: photo.uri }} style={styles.image} resizeMode="cover" />
              </Pressable>
              <Pressable style={styles.remove} onPress={() => onRemove(photo.id)} accessibilityRole="button" accessibilityLabel={`Remove picture ${at + 1}`}>
                <View style={styles.dot}>
                  <X size={13} color={color.text} />
                </View>
              </Pressable>
            </View>
          ))}
          {Array.from({ length: preparing }, (_, at) => (
            <View key={`preparing-${at}`} style={[styles.tile, styles.busy]} accessibilityLabel="Preparing picture">
              <ActivityIndicator color={color.text3} />
            </View>
          ))}
        </ScrollView>
      )}
      {notice !== null && <Text style={styles.notice} accessibilityRole="alert">{notice}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.s1 },
  row: { gap: space.s2, paddingTop: REACH, paddingRight: REACH, paddingBottom: space.s1 },
  tile: { width: TILE, height: TILE },
  look: { width: TILE, height: TILE, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: color.inputHover },
  image: { width: TILE, height: TILE },
  remove: { position: 'absolute', top: -REACH, right: -REACH, width: REMOVE_TAP, height: REMOVE_TAP, alignItems: 'center', justifyContent: 'center' },
  dot: { width: REMOVE_DOT, height: REMOVE_DOT, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.panel, borderWidth: 1, borderColor: color.lineStrong },
  busy: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: color.inputHover },
  notice: { color: color.text2, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m }
});
