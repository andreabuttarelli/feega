import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBack, useHardwareBack } from '../../nav/use-back';
import { color, space } from '../../theme';
import { Header, Lead } from './Header';

export enum Body {
  Scroll = 'scroll',
  Fixed = 'fixed'
}

type Props = {
  title?: string;
  lead?: Lead;
  actions?: ReactNode[];
  center?: ReactNode;
  body?: Body;
  footer?: ReactNode;
  children: ReactNode;
};

export function Screen({ title, lead = Lead.Back, actions, center, body = Body.Scroll, footer, children }: Props) {
  const { top, bottom } = useSafeAreaInsets();
  const back = useBack();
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
      <Header title={title} lead={lead} onLead={back} actions={actions} center={center} />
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
  content: { paddingHorizontal: space.gutter, paddingTop: space.s2, paddingBottom: space.s8, gap: space.s6 },
  footer: { paddingHorizontal: space.gutter, paddingTop: space.s3, gap: space.s2, backgroundColor: color.panel }
});
