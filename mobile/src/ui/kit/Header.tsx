import { ChevronLeft, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, space, type } from '../../theme';

export enum Lead {
  None = 'none',
  Back = 'back',
  Close = 'close'
}

export const HEADER_HEIGHT = 56;
const ICON = 24;
const BACK_GLYPH_INSET = 8;
const GLYPH_LEFT = (TAP - ICON) / 2 + BACK_GLYPH_INSET;
const PRESSED_OPACITY = 0.6;
const MAX_ACTIONS = 2;

type LeadProps = { lead: Lead; onLead: () => void };

function LeadButton({ lead, onLead }: LeadProps) {
  const Icon = lead === Lead.Close ? X : ChevronLeft;
  const label = lead === Lead.Close ? 'Close' : 'Back';

  return (
    <Pressable style={({ pressed }) => [styles.lead, pressed && styles.pressed]} onPress={onLead} accessibilityRole="button" accessibilityLabel={label}>
      <Icon size={ICON} color={color.text} strokeWidth={2} />
    </Pressable>
  );
}

type Props = { title?: string; lead?: Lead; onLead?: () => void; actions?: ReactNode[]; center?: ReactNode };

export function Header({ title, lead = Lead.None, onLead = () => undefined, actions = [], center }: Props) {
  const shown = actions.slice(0, MAX_ACTIONS);

  return (
    <View style={styles.bar}>
      {lead === Lead.None ? null : <LeadButton lead={lead} onLead={onLead} />}
      <View style={[styles.middle, lead === Lead.None && styles.rootTitle]}>
        {center ?? (title ? <Text style={lead === Lead.None ? type.large : type.title} numberOfLines={lead === Lead.None ? 2 : 1}>{title}</Text> : null)}
      </View>
      <View style={styles.actions}>{shown}</View>
    </View>
  );
}

export function HeaderAction({ children, label, onPress }: { children: ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingRight: space.gutter - space.s2 },
  lead: { width: TAP, height: TAP, marginLeft: space.gutter - GLYPH_LEFT, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, justifyContent: 'center', paddingLeft: space.s2 },
  rootTitle: { paddingLeft: space.gutter },
  actions: { flexDirection: 'row', alignItems: 'center' },
  action: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: PRESSED_OPACITY }
});
