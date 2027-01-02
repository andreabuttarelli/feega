import { useCallback, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBack, useHardwareBack } from '../../nav/use-back';
import type { Column } from '../../layout';
import { color, space, type } from '../../theme';
import { HEADER_HEIGHT, Header, Lead } from './Header';

export enum Body {
  Scroll = 'scroll',
  Fixed = 'fixed'
}

type Props = {
  title?: string;
  lead?: Lead;
  onBack?: () => boolean;
  actions?: ReactNode[];
  center?: ReactNode;
  body?: Body;
  column?: Column;
  footer?: ReactNode;
  overlay?: ReactNode;
  backdrop?: ReactNode;
  children: ReactNode;
};

export function Screen({ title, lead, onBack, actions, center, body = Body.Scroll, column, footer, overlay, backdrop, children }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  const { go, hasParent } = useBack();
  const back = useCallback(() => (onBack?.() ?? false) || go(), [onBack, go]);
  const shownLead = lead ?? (hasParent || onBack ? Lead.Back : Lead.None);
  useHardwareBack(back);

  const content =
    body === Body.Scroll ? (
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="never">
        {children}
      </ScrollView>
    ) : (
      <View style={styles.fill}>{children}</View>
    );

  return (
    <View style={[styles.root, { paddingTop: top }]}>
      {backdrop}
      <View style={[styles.head, column ? { maxWidth: column } : null]}>
        <Header title={shownLead === Lead.None ? title : undefined} lead={shownLead} onLead={back} actions={actions} center={center} />
      </View>
      {overlay ? <View pointerEvents="box-none" style={[styles.overlay, { top }]}>{overlay}</View> : null}
      {shownLead !== Lead.None && title && !center ? <Text style={[styles.heading, styles.head, column ? { maxWidth: column } : null]} numberOfLines={2}>{title}</Text> : null}
      {body === Body.Scroll ? (
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {content}
          {footer ? <View style={[styles.footer, { paddingBottom: Math.max(bottom, space.s4) }]}>{footer}</View> : null}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel },
  fill: { flex: 1 },
  head: { width: '100%', alignSelf: 'center' },
  overlay: { position: 'absolute', left: 0, right: 0, height: HEADER_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  heading: { ...type.large, paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  content: { flexGrow: 1, paddingHorizontal: space.gutter, paddingTop: space.s2, paddingBottom: space.s8, gap: space.s6 },
  footer: { paddingHorizontal: space.gutter, paddingTop: space.s3, gap: space.s2, backgroundColor: color.panel }
});
