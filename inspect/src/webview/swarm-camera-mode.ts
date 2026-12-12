export enum CameraMode {
  Off = 'off',
  Follow = 'follow',
  Once = 'once'
}

export enum CameraEvent {
  Toggle = 'toggle',
  Gesture = 'gesture',
  Focus = 'focus',
  Focused = 'focused'
}

const NEXT: Record<CameraEvent, Record<CameraMode, CameraMode>> = {
  [CameraEvent.Toggle]: { [CameraMode.Off]: CameraMode.Follow, [CameraMode.Follow]: CameraMode.Off, [CameraMode.Once]: CameraMode.Follow },
  [CameraEvent.Gesture]: { [CameraMode.Off]: CameraMode.Off, [CameraMode.Follow]: CameraMode.Off, [CameraMode.Once]: CameraMode.Off },
  [CameraEvent.Focus]: { [CameraMode.Off]: CameraMode.Once, [CameraMode.Follow]: CameraMode.Follow, [CameraMode.Once]: CameraMode.Once },
  [CameraEvent.Focused]: { [CameraMode.Off]: CameraMode.Off, [CameraMode.Follow]: CameraMode.Follow, [CameraMode.Once]: CameraMode.Off }
};

export const nextMode = (mode: CameraMode, event: CameraEvent): CameraMode => NEXT[event][mode];

export const movesCamera = (mode: CameraMode): boolean => mode === CameraMode.Follow;
