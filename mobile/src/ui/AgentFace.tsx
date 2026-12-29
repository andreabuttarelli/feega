import { View } from 'react-native';
import { colorOf, shapeOf } from '../../../packages/faces/src';
import type { SpeakerLook } from '../state/speaker';
import { ChatStatus } from '../state/status';
import { GrainBody } from './GrainBody';
import { LivingFeatures } from './LivingFeatures';
import { Dot } from './ProjectFace';

const DOT_RATIO = 0.3;

type Props = { look: SpeakerLook; size: number; status?: ChatStatus };

export function AgentFace({ look, size, status = ChatStatus.Idle }: Props) {
  const row = shapeOf(look.shape);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GrainBody shape={row.id} color={colorOf(look.color)} seed={look.seed} size={size} />
      <LivingFeatures key={look.face} start={look.face} row={row} size={size} />
      {status === ChatStatus.Idle ? null : <Dot size={Math.round(size * DOT_RATIO)} breathing={status === ChatStatus.Working} />}
    </View>
  );
}
