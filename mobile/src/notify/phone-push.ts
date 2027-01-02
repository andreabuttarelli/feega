import type { PushSettings } from '../../../packages/share-protocol/src/push';
import { persisted } from '../persisted';
import type { Api } from '../transport/relay';
import { DeviceRegistry, SwitchState, type Device } from './device-registry';
import { pushTokenPort } from './phone-notices';
import { AppFocus, DeviceReady, ViewingReporter } from './viewing-reporter';

let readApi: () => Api | null = () => null;

const registry = new DeviceRegistry(pushTokenPort, persisted);

const viewer = new ViewingReporter({
  report: (chat) => void registry.setViewing(readApi(), chat),
  every: (ms, run) => {
    const timer = setInterval(run, ms);

    return () => clearInterval(timer);
  }
});

registry.watch(() => {
  viewer.setReady(registry.current() ? DeviceReady.Registered : DeviceReady.Unregistered);
});

export const phonePush = {
  current: (): Device | null => registry.current(),
  watch: (listener: () => void): (() => void) => registry.watch(listener),
  setApi: (getApi: () => Api | null): void => {
    readApi = getApi;
  },
  register: (): Promise<Device | null> => registry.register(readApi()),
  setSetting: (key: keyof PushSettings, state: SwitchState): Promise<boolean> => registry.setSetting(readApi(), key, state),
  viewChat: (chat: string | null): void => viewer.open(chat),
  closeChat: (chat: string): void => viewer.close(chat),
  setFocus: (focus: AppFocus): void => viewer.setFocus(focus),
  reset: (): void => {
    viewer.setReady(DeviceReady.Unregistered);
    registry.reset();
  },
  unregister: (api: Api | null): Promise<void> => {
    viewer.setReady(DeviceReady.Unregistered);

    return registry.unregister(api);
  }
};
