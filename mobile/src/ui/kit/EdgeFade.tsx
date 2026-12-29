import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { color } from '../../theme';

const GRADIENT_ID = 'edge-fade';
const FADE_HEIGHT = 24;

export enum Edge {
  Top = 'top',
  Bottom = 'bottom'
}

const RUN: Record<Edge, { from: string; to: string }> = { [Edge.Top]: { from: '0', to: '1' }, [Edge.Bottom]: { from: '1', to: '0' } };

type Props = { edge?: Edge; ground?: string; height?: number };

export function EdgeFade({ edge = Edge.Top, ground = color.panel, height = FADE_HEIGHT }: Props) {
  const id = `${GRADIENT_ID}-${edge}`;

  return (
    <Svg pointerEvents="none" style={[styles.fade, { [edge]: 0 }]} width="100%" height={height}>
      <Defs>
        <LinearGradient id={id} x1="0" y1={RUN[edge].from} x2="0" y2={RUN[edge].to}>
          <Stop offset="0" stopColor={ground} stopOpacity={1} />
          <Stop offset="1" stopColor={ground} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0 }
});
