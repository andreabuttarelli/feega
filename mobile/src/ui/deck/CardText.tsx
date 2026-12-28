import { ArrowRight, Hourglass, Lock, Send, Undo2 } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { Sign, signOf } from '../../../../packages/swipe-model/src';
import { color, face, space } from '../../theme';
import { ProjectFace } from '../ProjectFace';
import type { CardData } from './types';

const WHO_AVATAR = 34;
const ASK_SIZE = 24;
const YES_SIZE = 16;
const RISK_SIZE = 13;
const ICON = 16;
const WARM = '#ff8a3d';

const SIGN_ICON = { [Sign.Undoable]: Undo2, [Sign.Held]: Hourglass, [Sign.Leaves]: Send, [Sign.Permanent]: Lock } as const;
const SIGN_INK: Record<Sign, string> = { [Sign.Undoable]: color.text2, [Sign.Held]: color.text2, [Sign.Leaves]: WARM, [Sign.Permanent]: WARM };

function Who({ card }: { card: CardData }) {
  return (
    <View style={styles.who}>
      <ProjectFace look={card.look} size={WHO_AVATAR} />
      <Text style={styles.agent} numberOfLines={1}>{card.agent}</Text>
      <Text style={styles.project} numberOfLines={1}>{card.project}</Text>
    </View>
  );
}

function Words({ card }: { card: CardData }) {
  const sign = signOf(card.kind);
  const Mark = SIGN_ICON[sign];

  return (
    <View style={styles.words}>
      <Text style={styles.ask} numberOfLines={3}>{card.brief.ask}</Text>
      <View style={styles.row}>
        <ArrowRight size={ICON} color={color.bright} strokeWidth={2.4} />
        <Text style={styles.yes} numberOfLines={2}>{card.brief.ifYes}</Text>
      </View>
      <View style={styles.row}>
        <Mark size={ICON} color={SIGN_INK[sign]} strokeWidth={2.2} />
        <Text style={[styles.risk, { color: SIGN_INK[sign] }]} numberOfLines={2}>{card.brief.afterwards}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  agent: { fontFamily: face.strong, fontSize: 14, color: color.bright, flexShrink: 0 },
  project: { fontFamily: face.body, fontSize: 14, color: color.text2, flexShrink: 1 },
  words: { gap: space.s3 },
  ask: { fontFamily: face.strong, fontSize: ASK_SIZE, lineHeight: ASK_SIZE + 5, letterSpacing: -ASK_SIZE * 0.035, color: color.bright },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s2 },
  yes: { flex: 1, fontFamily: face.body, fontSize: YES_SIZE, lineHeight: 21, color: '#e6e6e6' },
  risk: { flex: 1, fontFamily: face.body, fontSize: RISK_SIZE, lineHeight: 18 }
});

export const CardText = { Who, Words };
