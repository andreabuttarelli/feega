import { Platform } from 'react-native';

export const HIDDEN_FROM_READERS = Platform.select({
  web: { 'aria-hidden': true },
  default: { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const }
});
