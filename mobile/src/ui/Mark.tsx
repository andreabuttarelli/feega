import Svg, { Path } from 'react-native-svg';
import { color } from '../theme';

const LOBE = 'M61.87 142.25A57 57 0 1 1 136.13 142.25A69.5 69.5 0 0 0 61.87 142.25Z';
const TURNS = [0, 90, 180, 270] as const;
const VIEW = 300;
const CENTER = 150;

export function Mark({ size = 24, fill = color.primary }: { size?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`} fill={fill}>
      {TURNS.map((turn) => (
        <Path key={turn} d={LOBE} transform={`rotate(${turn} ${CENTER} ${CENTER})`} />
      ))}
    </Svg>
  );
}
