import { describe, expect, it, vi } from 'vitest';
import { AccountState, CloudAction, CloudSignIn, ToHost, ToView } from '../../../../inspect/src/messages';
import { SignIn } from './account';
import { accountMessageOf, cloudStateOf, onCloudAction, onEditorSignOut } from './cloud-actions';

const EDITOR = {};
const asked = (action: CloudAction, source: unknown = EDITOR) => ({ source, data: { kind: ToHost.CloudAction, action } }) as unknown as MessageEvent;

function table() {
  return Object.fromEntries(Object.values(CloudAction).map((action) => [action, vi.fn()])) as Record<CloudAction, ReturnType<typeof vi.fn>>;
}

describe('onCloudAction', () => {
  it('runs the handler of the action the editor asked for', () => {
    const handlers = table();

    onCloudAction(() => EDITOR as Window, handlers)(asked(CloudAction.DownloadPatch));

    expect(handlers[CloudAction.DownloadPatch]).toHaveBeenCalledOnce();
    expect(handlers[CloudAction.LocalAgent]).not.toHaveBeenCalled();
  });

  it('ignores a message that does not come from the editor', () => {
    const handlers = table();

    onCloudAction(() => EDITOR as Window, handlers)(asked(CloudAction.Projects, {}));

    expect(handlers[CloudAction.Projects]).not.toHaveBeenCalled();
  });

  it('ignores other message kinds and unknown actions', () => {
    const handlers = table();
    const listener = onCloudAction(() => EDITOR as Window, handlers);

    listener({ source: EDITOR, data: { kind: 'selected' } } as unknown as MessageEvent);
    listener({ source: EDITOR, data: { kind: ToHost.CloudAction, action: 'nope' } } as unknown as MessageEvent);

    Object.values(handlers).forEach((handler) => expect(handler).not.toHaveBeenCalled());
  });
});

describe('cloudStateOf', () => {
  it('turns the account into the signed-in state with the login', () => {
    expect(cloudStateOf({ account: { signIn: SignIn.SignedIn, login: 'ada' }, ready: true })).toEqual({ signIn: CloudSignIn.SignedIn, login: 'ada', ready: true, refused: undefined, pullRequest: undefined });
  });

  it('keeps the refusal and the pull request', () => {
    const state = cloudStateOf({ account: { signIn: SignIn.SignedOut }, ready: false, refused: 'private', pullRequest: 'u' });

    expect(state).toMatchObject({ signIn: CloudSignIn.SignedOut, refused: 'private', pullRequest: 'u', ready: false });
  });
});

describe('accountMessageOf', () => {
  it('tells the editor the web session user is signed in', () => {
    expect(accountMessageOf('ada@x.dev')).toEqual({ kind: ToView.Account, state: AccountState.SignedIn, email: 'ada@x.dev' });
  });
});

describe('onEditorSignOut', () => {
  it('signs the web session out when the editor asks', () => {
    const signOut = vi.fn();

    onEditorSignOut(() => EDITOR as Window, signOut)({ source: EDITOR, data: { kind: ToHost.SignOut } } as unknown as MessageEvent);

    expect(signOut).toHaveBeenCalledOnce();
  });

  it('ignores the same message from anyone else', () => {
    const signOut = vi.fn();

    onEditorSignOut(() => EDITOR as Window, signOut)({ source: {}, data: { kind: ToHost.SignOut } } as unknown as MessageEvent);

    expect(signOut).not.toHaveBeenCalled();
  });
});
