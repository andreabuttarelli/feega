import { Platform } from 'react-native';
import { storefrontOf, type Storefront } from './storefront-of';

export { deleteWarningOf, inAppStorefront, storefrontOf, type Storefront } from './storefront-of';

export const STOREFRONT: Storefront = storefrontOf(Platform.OS);
