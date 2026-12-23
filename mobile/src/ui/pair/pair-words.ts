export enum Way {
  App = 'app',
  Terminal = 'terminal'
}

export const WAY_LABEL: Record<Way, string> = { [Way.App]: 'Feega app', [Way.Terminal]: 'terminal' };

export const STEPS: Record<Way, string[]> = {
  [Way.App]: ['Open Feega on your computer', 'Press your phone, next to Share', 'Scan the code you see'],
  [Way.Terminal]: ['In your project, run', 'Scan the code it shows']
};

export const TERMINAL_COMMAND = 'npx feega pair';
export const TERMINAL_STEP = 0;

export const TITLE = 'use your computer';
export const SCAN_TITLE = 'point at the code';
export const SCAN_NOTE = "It's on your computer's screen. It works once, for two minutes.";
export const DONE_TITLE = "you're connected";
export const DONE_NOTE = "This phone now opens what's on your computer, from anywhere.";
export const CLOUD_LINE = 'or work in Cloud';
export const PASTE_LINE = 'paste a link instead';
export const PASTE_PLACEHOLDER = 'Paste the link from your computer';
export const CAMERA_ASK = 'Allow the camera';
