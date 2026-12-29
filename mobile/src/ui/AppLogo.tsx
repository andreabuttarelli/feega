import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SvgUri } from 'react-native-svg';
import { isDrawing } from '../state/connect-cards';
import { color, face, font, radius } from '../theme';

const TILE = 36;
const MARK = 22;

export function AppLogo({ url, name }: { url: string | null; name: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown = url !== failed ? url : null;

  return (
    <View style={styles.tile}>
      {shown && isDrawing(shown) && <SvgUri uri={shown} width={MARK} height={MARK} onError={() => setFailed(shown)} />}
      {shown && !isDrawing(shown) && <Image source={{ uri: shown }} style={styles.picture} onError={() => setFailed(shown)} />}
      {!shown && <Text style={styles.initial}>{name.slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: TILE, height: TILE, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: color.paper },
  picture: { width: MARK, height: MARK },
  initial: { fontFamily: face.strong, fontSize: font.body, color: color.paperInk }
});
