import { useMemo } from 'react';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';
import { SHAPES, outlineOf } from '../state/face-shapes';
import { textureOf } from '../state/face-texture';
import type { FaceColor } from '../state/face-colors';

export const BALL = 40;
export const CENTRE = 20;
export const PAD = 6;
export const VIEW = BALL + PAD * 2;
export const BODY_SHARE = 0.9;

const WIDE = 100;
const MID = 40;
const CELL_WIDE = 3;
const CELL_MID = 2;
const CELL_SMALL = 1.5;

const outlines = new Map<string, string>();

const outlineFor = (id: string): string => {
  const known = outlines.get(id);
  if (known) {
    return known;
  }

  const path = outlineOf(SHAPES.find((row) => row.id === id) ?? SHAPES[0]);
  outlines.set(id, path);

  return path;
};

const cellsFor = (size: number): number => {
  const cell = size > WIDE ? CELL_WIDE : size > MID ? CELL_MID : CELL_SMALL;

  return Math.round((size * VIEW) / BALL / cell);
};

type Props = { shape: string; color: FaceColor; seed: number; size: number; children?: React.ReactNode };

export function GrainBody({ shape, color, seed, size, children }: Props) {
  const cells = cellsFor(size);
  const texture = useMemo(() => textureOf(color, cells, seed), [color, cells, seed]);
  const drawSize = (size * VIEW * BODY_SHARE) / BALL;
  const clip = `body-${shape}`;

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
      {children}
    </Svg>
  );
}
