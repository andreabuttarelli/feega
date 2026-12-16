export type OverlayState = { settings: boolean; onboarding: boolean };

export const editorHidden = ({ settings, onboarding }: OverlayState) => settings || onboarding;
