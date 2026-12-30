import { requireOptionalNativeModule } from 'expo';

export type FeegaUpdate = {
  versionCode: () => number;
  mayInstall: () => boolean;
  askInstall: () => void;
  unmetered: () => boolean;
  download: (url: string, sha256: string, versionCode: number) => Promise<boolean>;
  install: (versionCode: number) => Promise<void>;
  waitToInstall: (versionCode: number) => void;
  cancelWait: () => void;
};

export const feegaUpdate = requireOptionalNativeModule<FeegaUpdate>('FeegaUpdate');
