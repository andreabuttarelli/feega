import { describe, expect, it } from 'vitest';
import { AlertKind, type Alert } from '../../../inspect/src/host/ai/agent-alert';
import { desktopAlerts, type Note } from './alerts';

const FACE = 'data:image/png;base64,AAAA';
const alert: Alert = { kind: AlertKind.Finished, chat: 'c1', title: 'Ada finished', text: 'shop' };

const handed = (given: Alert) => {
  const notes: Note[] = [];
  const alerts = desktopAlerts({ focused: () => false, active: () => null, reveal: () => undefined, openChat: () => undefined, badge: () => undefined, notify: (note) => (notes.push(note), { close: () => undefined }) });
  alerts.show('tab', given);

  return notes;
};

describe('a notification from the desktop app', () => {
  it('carries the title, the body and the face', () => {
    expect(handed({ ...alert, face: FACE })).toEqual([{ title: 'Ada finished', text: 'shop', face: FACE }]);
  });

  it('drops a face that is not a PNG data URL', () => {
    expect(handed({ ...alert, face: '/etc/passwd' })).toEqual([{ title: 'Ada finished', text: 'shop' }]);
  });
});
