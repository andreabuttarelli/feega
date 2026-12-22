import { X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SentImage } from '../transport/types';
import { color, face, font, leading, space } from '../theme';
import { usePicture } from './use-picture';

const MAX_ZOOM = 5;

type PageProps = { chat: string; image: SentImage; width: number; height: number; label: string };

function Page({ chat, image, width, height, label }: PageProps) {
  const shown = usePicture(chat, image);

  if (shown === null) {
    return (
      <View style={[styles.page, { width, height }]} accessibilityLabel="Loading picture">
        <ActivityIndicator color={color.text3} />
      </View>
    );
  }

  if ('reason' in shown) {
    return (
      <View style={[styles.page, { width, height }]}>
        <Text style={styles.reason}>{shown.reason}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ width, height }}
      contentContainerStyle={[styles.page, { width, height }]}
      maximumZoomScale={MAX_ZOOM}
      minimumZoomScale={1}
      centerContent
      alwaysBounceVertical={false}
      alwaysBounceHorizontal={false}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
    >
      <Image source={{ uri: shown.uri }} style={{ width, height }} resizeMode="contain" accessibilityLabel={label} />
    </ScrollView>
  );
}

type Props = { chat: string; images: SentImage[]; start: number; onClose: () => void };

export function PictureViewer({ chat, images, start, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [at, setAt] = useState(start);
  const pageHeight = height - top - bottom - 64;

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => setAt(Math.round(event.nativeEvent.contentOffset.x / width));

  return (
    <Modal animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={[styles.root, { paddingTop: top, paddingBottom: bottom }]}>
        <View style={styles.head}>
          <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close picture">
            <X size={22} color={color.text} />
          </Pressable>
          <Text style={styles.count} accessibilityLabel={`Picture ${at + 1} of ${images.length}`}>{images.length > 1 ? `${at + 1} of ${images.length}` : ''}</Text>
        </View>
        <FlatList
          data={images}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={start}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          keyExtractor={(image, index) => `${'hash' in image ? image.hash : image.uri}:${index}`}
          onMomentumScrollEnd={settle}
          renderItem={({ item, index }) => <Page chat={chat} image={item} width={width} height={pageHeight} label={`Picture ${index + 1}`} />}
        />
      </View>
    </Modal>
  );
}

const CLOSE_GLYPH_INSET = 11;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.black },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 56, paddingLeft: space.gutter - CLOSE_GLYPH_INSET, paddingRight: space.gutter },
  count: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  page: { alignItems: 'center', justifyContent: 'center' },
  reason: { padding: space.s6, color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b, textAlign: 'center' }
});
