import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { modeTitle } from '../state/who';
import { creditsOf, effortOf, groupsOf, highlightModels, modelOf } from '../state/models';
import { LineAction, lineOf } from '../state/upgrade';
import { useTransport } from '../transport/context';
import type { ChatSetup, Option } from '../transport/types';
import { color, face, font, radius, space, type } from '../theme';
import { Check } from 'lucide-react-native';
import { MakerLogo, isMaker } from './Logos';
import { Sheet, SheetSize } from './Sheet';
import { SheetLabel, SheetRow, TAP } from './SheetRow';
import { dismissed } from './upgrade-dismissed';

type Props = { thread: string; setup: ChatSetup; agentName: string; onClose: () => void };

function ModelRow({ value, selected, first, onPress }: { value: Option; selected: boolean; first: boolean; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.row, !first && styles.divided, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={value.name} accessibilityState={{ selected }}>
      <View style={styles.rowText}>
        <View style={styles.nameLine}>
          <Text style={styles.rowName} numberOfLines={1}>{value.name}</Text>
          {value.zeroRetention ? <Text style={styles.zdr}>ZDR</Text> : null}
          {value.fresh ? <Text style={styles.zdr}>New</Text> : null}
        </View>
        {value.description ? <Text style={styles.rowNote} numberOfLines={1}>{value.description}</Text> : null}
      </View>
      {value.credits !== undefined ? <Text style={styles.cost}>{creditsOf(value.credits)}</Text> : null}
      <View style={styles.tick}>{selected ? <Check size={CHECK} color={color.bright} /> : null}</View>
    </Pressable>
  );
}

export function ModelSheet({ thread, setup, agentName, onClose }: Props) {
  const transport = useTransport();
  const [more, setMore] = useState(false);
  const [, hide] = useState(0);
  const model = modelOf(setup.configs);
  const effort = effortOf(setup.configs);
  const { shown, more: rest } = model ? highlightModels(setup.provider, model.values, model.current) : { shown: [], more: [] };
  const line = lineOf(setup.upgrade, setup.provider, dismissed);

  return (
    <Sheet title="Model" onClose={onClose} size={SheetSize.Tall}>
      {line ? (
        <View style={styles.line}>
          <Text style={styles.lineText}>{line.text}</Text>
          {line.action ? (
            <Pressable style={styles.action} onPress={() => void transport.upgrade(thread)} accessibilityRole="button" accessibilityLabel={`${line.action} model`}>
              <Text style={styles.actionText}>{line.action}</Text>
            </Pressable>
          ) : null}
          {line.dismissible ? (
            <Pressable style={styles.action} onPress={() => (dismissed.add(line.key), hide((n) => n + 1))} accessibilityRole="button" accessibilityLabel="Dismiss">
              <Text style={styles.dismiss}>Not now</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {model ? (
        <>
          {groupsOf([...shown, ...(more ? rest : [])]).map((group) => (
            <View key={group.label ?? ''} style={styles.maker}>
              {group.label ? (
                <View style={styles.makerHead}>
                  {isMaker(group.label) ? <MakerLogo maker={group.label} size={MARK} fill={color.text2} /> : null}
                  <Text style={styles.makerName}>{group.label}</Text>
                </View>
              ) : null}
              <View style={styles.card}>
                {group.values.map((value, at) => (
                  <ModelRow key={value.id} value={value} selected={value.id === model.current} first={at === 0} onPress={() => void transport.setConfig(thread, model.id, value.id)} />
                ))}
              </View>
            </View>
          ))}
          {rest.length > 0 && !more ? <SheetRow title="More models" note={`${rest.length} more`} chevron onPress={() => setMore(true)} /> : null}
          {[...shown, ...rest].some((value) => value.zeroRetention) ? <Text style={styles.legend}>ZDR: the model&apos;s provider keeps no copy of your prompts.</Text> : null}
        </>
      ) : null}
      {effort ? (
        <>
          <SheetLabel text="Effort" />
          <View style={styles.segments}>
            {effort.values.map((value) => (
              <Pressable key={value.id} style={[styles.segment, value.id === effort.current && styles.active]} onPress={() => void transport.setConfig(thread, effort.id, value.id)} accessibilityRole="button" accessibilityState={{ selected: value.id === effort.current }} accessibilityLabel={`Effort ${value.name}`}>
                <Text style={[styles.segmentText, value.id === effort.current && styles.activeText]} numberOfLines={1}>{value.name}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {setup.modes.length > 0 ? (
        <>
          <SheetLabel text={modeTitle(agentName)} />
          {setup.modes.map((mode) => (
            <SheetRow key={mode.id} title={mode.name} note={mode.description} selected={mode.id === setup.mode} onPress={() => void transport.setMode(thread, mode.id)} />
          ))}
        </>
      ) : null}
    </Sheet>
  );
}

const MARK = 16;
const CHECK = 18;
const ROW_MIN = 56;

const styles = StyleSheet.create({
  maker: { gap: space.s2, paddingTop: space.s4 },
  makerHead: { flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: space.s1 },
  makerName: { ...type.small, color: color.text2 },
  card: { borderRadius: radius.lg, backgroundColor: color.panel, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: ROW_MIN, paddingLeft: space.s4, paddingRight: space.s3 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.divider },
  pressed: { backgroundColor: color.card },
  rowText: { flex: 1, gap: space.s1 / 2, paddingVertical: space.s2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  zdr: { ...type.small, color: color.text3, letterSpacing: 0.4 },
  legend: { ...type.small, color: color.text3, paddingTop: space.s3 },
  rowName: { ...type.body, color: color.bright },
  rowNote: { ...type.small, color: color.text3 },
  cost: { ...type.body, color: color.text2 },
  tick: { width: CHECK, alignItems: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.s2, paddingLeft: space.s3, borderRadius: radius.lg, backgroundColor: color.accentSoft },
  lineText: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.body, paddingVertical: space.s3 },
  action: { minHeight: TAP, minWidth: TAP, paddingHorizontal: space.s3, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: color.text, fontFamily: face.strong, fontSize: font.body },
  dismiss: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  segments: { flexDirection: 'row', padding: space.s1, borderRadius: radius.lg, backgroundColor: color.panel },
  segment: { flex: 1, height: TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  active: { backgroundColor: color.tile },
  segmentText: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  activeText: { color: color.text, fontFamily: face.strong }
});
