export enum Runtime {
  Web = 'web',
  ExpoGo = 'expo-go',
  Own = 'own'
}

export const CALLBACK_PATH = 'auth/callback';
export const OWN_SCHEME = 'feega-mobile';

export type Where = { origin: string; expoUrl: string };

const REDIRECT: Record<Runtime, (where: Where) => string> = {
  [Runtime.Web]: (where) => `${where.origin}/${CALLBACK_PATH}`,
  [Runtime.ExpoGo]: (where) => where.expoUrl,
  [Runtime.Own]: () => `${OWN_SCHEME}://${CALLBACK_PATH}`
};

export const redirectFor = (runtime: Runtime, where: Where): string => REDIRECT[runtime](where);

export const isCallback = (link: string, redirect: string): boolean => link.startsWith(redirect);
