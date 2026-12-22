import { CameraView, useCameraPermissions } from 'expo-camera';
import { RefreshCcw, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Image, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Facing, Stage, flipped, stageOf, wordsOf } from '../state/camera';
import { color, face, font, radius, space } from '../theme';
import { Button, ButtonLook } from './Button';

const SHUTTER = 72;
const QUALITY = 0.8;

type Props = { onUse: (uri: string) => void; onClose: () => void };

export function CameraScreen({ onUse, onClose }: Props) {
  const [permission, ask] = useCameraPermissions();
  const [facing, setFacing] = useState(Facing.Back);
  const [shot, setShot] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const camera = useRef<CameraView>(null);
  const { top, bottom } = useSafeAreaInsets();
  const stage = stageOf({ permission, shot, broken });
  const words = wordsOf(stage);

  const take = async () => {
    try {
      const taken = await camera.current?.takePictureAsync({ quality: QUALITY, exif: false });
      setShot(taken?.uri ?? null);
    } catch {
      setBroken(true);
    }
  };

  const use = () => {
    if (shot !== null) {
      onUse(shot);
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.screen}>
        {stage === Stage.Live && <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} onMountError={() => setBroken(true)} />}
        {stage === Stage.Review && shot !== null && <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} resizeMode="contain" accessibilityLabel="Picture taken" />}

        <Pressable style={[styles.round, styles.close, { top: top + space.s2 }]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close camera">
          <X size={20} color={color.text} />
        </Pressable>

        {words !== null && (
          <View style={styles.words}>
            <Text style={styles.text}>{words}</Text>
            {stage === Stage.Ask && <Button label="Allow the camera" onPress={() => void ask()} />}
            {stage === Stage.Settings && <Button label="Open Settings" onPress={() => void Linking.openSettings()} />}
          </View>
        )}

        {stage === Stage.Live && (
          <View style={[styles.bar, { paddingBottom: bottom + space.s4 }]}>
            <View style={styles.side} />
            <Pressable style={styles.shutter} onPress={() => void take()} accessibilityRole="button" accessibilityLabel="Take picture" />
            <Pressable style={[styles.round, styles.side]} onPress={() => setFacing(flipped(facing))} accessibilityRole="button" accessibilityLabel="Flip camera">
              <RefreshCcw size={20} color={color.text} />
            </Pressable>
          </View>
        )}

        {stage === Stage.Review && (
          <View style={[styles.review, { paddingBottom: bottom + space.s4 }]}>
            <View style={styles.choice}>
              <Button label="Retake" look={ButtonLook.Secondary} onPress={() => setShot(null)} />
            </View>
            <View style={styles.choice}>
              <Button label="Use" onPress={use} />
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  round: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', left: space.gutter, zIndex: 1 },
  words: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4, paddingHorizontal: space.gutter },
  text: { color: color.text2, fontFamily: face.body, fontSize: font.body, textAlign: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.s6 },
  side: { width: 44, height: 44 },
  shutter: { width: SHUTTER, height: SHUTTER, borderRadius: SHUTTER / 2, borderWidth: 4, borderColor: color.text, backgroundColor: color.text2 },
  review: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: space.s3, paddingHorizontal: space.gutter },
  choice: { flex: 1 }
});
