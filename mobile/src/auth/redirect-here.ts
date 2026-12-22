import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { CALLBACK_PATH, redirectFor, Runtime } from './redirect';

export const runtimeHere = (): Runtime => {
  if (Platform.OS === 'web') {
    return Runtime.Web;
  }

  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient ? Runtime.ExpoGo : Runtime.Own;
};

export const redirectHere = (): string => redirectFor(runtimeHere(), { origin: globalThis.location?.origin ?? '', expoUrl: Linking.createURL(CALLBACK_PATH) });
