import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { modeTitle } from '../state/who';
import { effortOf, groupsOf, highlightModels, modelOf } from '../state/models';
import { LineAction, lineOf } from '../state/upgrade';
import { useTransport } from '../transport/context';
import type { ChatSetup } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { Sheet, SheetSize } from './Sheet';
import { SheetLabel, SheetRow, TAP } from './SheetRow';
import { dismissed } from './upgrade-dismissed';

type Props = { thread: string; setup: ChatSetup; agentName: string; onClose: () => void };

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
          <SheetLabel text="Model" />
          {groupsOf([...shown, ...(more ? rest : [])]).map((group) => (
            <View key={group.label ?? ''}>
              {group.label ? <SheetLabel text={group.label} /> : null}
              {group.values.map((value) => (
                <SheetRow key={value.id} title={value.name} note={value.description} selected={value.id === model.current} onPress={() => void transport.setConfig(thread, model.id, value.id)} />
              ))}
            </View>
          ))}
          {rest.length > 0 && !more ? <SheetRow title="More models" note={`${rest.length} more`} chevron onPress={() => setMore(true)} /> : null}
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

const styles = StyleSheet.create({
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
