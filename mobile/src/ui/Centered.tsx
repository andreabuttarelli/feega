import type { ComponentType, ReactNode } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Column, Pointer, layoutFor, Size } from '../layout';

export const useLayout = () => {
  const { width, height } = useWindowDimensions();

  return layoutFor(width, height, Platform.OS === 'web' ? Pointer.Fine : Pointer.Coarse);
};

const WIDE_WEB_ZOOM = 1.3;

export function Centered({ width, style, children }: { width: Column; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { size } = useLayout();
  const zoom = Platform.OS === 'web' && size === Size.Wide ? ({ zoom: WIDE_WEB_ZOOM } as object) : null;

  return (
    <View style={[styles.outer, zoom]}>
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
