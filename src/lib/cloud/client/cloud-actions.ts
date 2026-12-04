import { AccountState, CloudAction, CloudSignIn, ToHost, ToView, type CloudState } from '../../../../inspect/src/messages';

export type CloudHandlers = Record<CloudAction, () => unknown>;

type Facts = { account: { signIn: string; login?: string }; ready: boolean; refused?: string; pullRequest?: string };

const isAction = (value: unknown): value is CloudAction => Object.values(CloudAction).includes(value as CloudAction);

export const onCloudAction = (editor: () => Window | null, handlers: CloudHandlers) => (event: MessageEvent) => {
  const { kind, action } = event.data ?? {};
  if (event.source !== editor() || kind !== ToHost.CloudAction || !isAction(action)) {
    return;
  }

  handlers[action]();
};

export const cloudStateOf = ({ account, ready, refused, pullRequest }: Facts): CloudState => ({ signIn: account.signIn as unknown as CloudSignIn, login: account.login, ready, refused, pullRequest });

export const accountMessageOf = (email: string) => ({ kind: ToView.Account, state: AccountState.SignedIn, email });

export const onEditorSignOut = (editor: () => Window | null, signOut: () => unknown) => (event: MessageEvent) => {
  if (event.source === editor() && event.data?.kind === ToHost.SignOut) {
    signOut();
  }
};
