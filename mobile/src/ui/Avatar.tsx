import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { HIDDEN_FROM_READERS } from './hidden';
import { FACES, arcPath, decalTransform, inkOn, lookOf, type Feature } from '../../../packages/faces/src';

const VIEW = 40;
const BALL_RADIUS = 20;

type Props = { name: string; size?: number };

export const drawn = (feature: Feature, yaw: number, ink: string, at: number) => {
  const transform = decalTransform(feature.x + yaw, feature.y, feature.kind === 'capsule' ? feature.tilt : 0);
  if (feature.kind === 'arc') {
    return (
      <G key={at} transform={transform}>
        <Path d={arcPath(feature)} fill="none" stroke={ink} strokeWidth={feature.weight ?? 3} strokeLinecap="round" />
      </G>
    );
  }

  const w = feature.kind === 'dot' ? feature.r * 2 : feature.w;
  const h = feature.kind === 'dot' ? feature.r * 2 : feature.h;

  return (
    <G key={at} transform={transform}>
      <Rect x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.min(w, h) / 2} fill={ink} />
    </G>
  );
};

export function Avatar({ name, size = 28 }: Props) {
  const look = lookOf(name);
  const face = FACES[look.face];
  const ink = inkOn(look.fill);

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`} {...HIDDEN_FROM_READERS}>
      <Circle cx={BALL_RADIUS} cy={BALL_RADIUS} r={BALL_RADIUS} fill={look.fill} />
      <G transform={`rotate(${face.roll} ${BALL_RADIUS} ${BALL_RADIUS})`}>
        {face.features.map((feature, at) => drawn(feature, face.yaw, ink, at))}
      </G>
    </Svg>
  );
}
