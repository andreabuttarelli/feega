import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { color } from '../theme';

const GRADIENT_ID = 'note-shade';
const SOLID_UNTIL = '0.6';

export function NoteShade() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={GRADIENT_ID} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset={SOLID_UNTIL} stopColor={color.panel} stopOpacity={1} />
            <Stop offset="1" stopColor={color.panel} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50%" cy="50%" rx="50%" ry="50%" fill={`url(#${GRADIENT_ID})`} />
      </Svg>
    </View>
  );
}
