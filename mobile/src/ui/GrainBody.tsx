import { memo, useId, useMemo } from 'react';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';
import { BALL, BODY_SHARE, PAD, VIEW, cellsFor, outlineFor, textureOf, type FaceColor } from '../../../packages/faces/src';

type Props = { shape: string; color: FaceColor; seed: number; size: number };

export const GrainBody = memo(function GrainBody({ shape, color, seed, size }: Props) {
  const cells = cellsFor(size);
  const texture = useMemo(() => textureOf(color, cells, seed), [color, cells, seed]);
  const drawSize = (size * VIEW * BODY_SHARE) / BALL;
  const clip = `body-${useId().replace(/\W/g, '')}`;

  return (
    <Svg width={drawSize} height={drawSize} viewBox={`${-PAD} ${-PAD} ${VIEW} ${VIEW}`}>
      <Defs>
        <ClipPath id={clip}>
          <Path d={outlineFor(shape)} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${clip})`}>
        <G transform={`translate(${-PAD} ${-PAD}) scale(${VIEW / cells})`}>
          {texture.shades.map((one) => (
            <Path key={one.fill} d={one.path} fill={one.fill} />
          ))}
        </G>
      </G>
    </Svg>
  );
});
