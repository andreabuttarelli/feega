import { describe, expect, it } from 'vitest';
import { Leaving, leaveDialogOf } from './leave';
import { Pending } from './unsaved';

describe('leaveDialogOf', () => {
  it('tells the changes will be lost when leaving to the projects with pending changes', () => {
    const view = leaveDialogOf(Leaving.Projects, Pending.Yes);

    expect(view.text).toMatch(/lost/);
    expect(view.go).toBe('Leave anyway');
  });

  it('says a reboot keeps what was saved and loses the rest', () => {
    const view = leaveDialogOf(Leaving.Reboot, Pending.Yes);

    expect(view.text).toMatch(/saved/);
    expect(view.text).toMatch(/lost/);
    expect(view.go).toBe('Reboot anyway');
  });

  it('a reboot with nothing pending does not talk about losing anything', () => {
    expect(leaveDialogOf(Leaving.Reboot, Pending.No).text).not.toMatch(/lost/);
  });
});
