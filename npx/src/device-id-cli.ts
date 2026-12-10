type Print = { deviceId: () => string; say: (line: string) => void };

export function printDeviceId({ deviceId, say }: Print): number {
  say(deviceId());

  return 0;
}
