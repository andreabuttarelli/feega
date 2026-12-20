import type { ComponentType, ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Column, layoutFor } from '../layout';
import { brand } from '../theme';

export const useLayout = () => layoutFor(useWindowDimensions().width);

export function Centered({ width, style, children }: { width: Column; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={styles.outer}>
      <View style={[styles.inner, { maxWidth: width }, style]}>{children}</View>
    </View>
  );
}

export const inColumn = (Screen: ComponentType, width: Column) =>
  function InColumn() {
    return (
      <Centered width={width}>
        <Screen />
      </Centered>
    );
  };

const styles = StyleSheet.create({
  outer: { flex: 1, alignItems: 'center', backgroundColor: 'transparent' },
  inner: { flex: 1, width: '100%' }
});
