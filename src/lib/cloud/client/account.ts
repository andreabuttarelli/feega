export enum SignIn {
  Unavailable = 'unavailable',
  SignedOut = 'signed-out',
  SignedIn = 'signed-in'
}

export type Account = { signIn: SignIn; login?: string; avatar?: string; installUrl?: string; clientPreview?: boolean };

export type Repo = { name: string; private: boolean; branch: string; updated?: string };

export type Access = { repos: Repo[]; needsInstall: boolean; installUrl: string };

export type Refusal = { error: string; installUrl?: string; connectUrl?: string };
