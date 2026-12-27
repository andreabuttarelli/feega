await scene({
  step: 'features',
  has: Object.fromEntries(['requestIdleCallback', 'EyeDropper', 'OffscreenCanvas', 'SpeechRecognition', 'webkitSpeechRecognition', 'Notification', 'showDirectoryPicker'].map((name) => [name, name in window])),
  css: Object.fromEntries([['field-sizing', 'content'], ['content-visibility', 'auto'], ['zoom', '2'], ['-webkit-app-region', 'drag'], ['anchor-name', '--a'], ['corner-shape', 'squircle']].map(([name, value]) => [name, CSS.supports(name, value)])),
  agent: navigator.userAgent
});
