import { describe, expect, it } from 'vitest';
import { ChatState, DeskAct, ProjectKind, ProjectStatus, type DeskState } from './webview/project-menu';
import { deskActIn, deskActLine, packDesk, remoteAct, unpackDesk } from './desk-wire';

const ICON = 'data:image/png;base64,AAAA';

const chat = (id: string) => ({ project: 't1', projectKey: 'k1', projectName: 'shop', icon: ICON, chat: id, title: id, agent: 'claude', slug: null, face: null, updatedAt: 1, state: ChatState.Idle });

const desk: DeskState = {
  projects: [{ key: 't1', kind: ProjectKind.Open, name: 'shop', status: ProjectStatus.Ready, working: false, waiting: 0, current: true, at: 0, icon: ICON }],
  cloud: [],
  chats: [chat('a'), chat('b')],
  railOpen: true,
  railWidth: 272,
  signedIn: true,
  fullScreen: false,
  platform: 'darwin',
  updateReady: true
};

describe('the desk on the wire', () => {
  it('sends each icon once and gives every row its own back', () => {
    const packed = packDesk(desk);

    expect(JSON.stringify(packed).split(ICON)).toHaveLength(2);
    expect(unpackDesk(packed)).toEqual(desk);
  });

  it('takes the sidebar acts and no act that needs the computer', () => {
    expect(remoteAct({ act: DeskAct.ChatRail, key: '{"op":"pin","id":"a"}' })).toEqual({ act: DeskAct.ChatRail, key: '{"op":"pin","id":"a"}' });
    expect(remoteAct({ act: DeskAct.FilterRename, key: 'old', chat: 'new' })).toEqual({ act: DeskAct.FilterRename, key: 'old', chat: 'new' });
    for (const act of [DeskAct.PickFolder, DeskAct.ShowFolder, DeskAct.InstallUpdate, DeskAct.CloseProject, DeskAct.SignOut, DeskAct.Switch, DeskAct.ToggleRail, DeskAct.SetRailWidth]) {
      expect(remoteAct({ act, key: 'x' })).toBeNull();
    }
    expect(remoteAct({ act: DeskAct.ChatRail, key: 7 })).toBeNull();
    expect(remoteAct({ act: DeskAct.ChatRail, key: 'x'.repeat(20_000) })).toBeNull();
  });

  it('carries an act to the desktop as one line and refuses a forged one', () => {
    const line = deskActLine({ act: DeskAct.FilterAll });

    expect(line).not.toContain('\n');
    expect(deskActIn(line)).toEqual({ act: DeskAct.FilterAll });
    expect(deskActIn('feega-desk-act {"act":"sign-out"}')).toBeNull();
    expect(deskActIn('feega-desk-act {')).toBeNull();
  });
});
