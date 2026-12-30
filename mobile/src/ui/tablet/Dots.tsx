import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { SHELL_TOKENS } from '../../../../packages/desktop-ui/src/shell';

const DOT_GRID = 24;
const DOT_RADIUS = 1;
const DOT_OPACITY = 0.14;

export function Dots() {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="start-dots" width={DOT_GRID} height={DOT_GRID} patternUnits="userSpaceOnUse">
          <Circle cx={DOT_GRID / 2} cy={DOT_GRID / 2} r={DOT_RADIUS} fill={SHELL_TOKENS.text} opacity={DOT_OPACITY} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#start-dots)" />
    </Svg>
  );
}
