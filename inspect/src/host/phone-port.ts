export enum PhoneState {
  Closed = 'closed',
  Ready = 'ready',
  SignIn = 'sign-in',
  Off = 'off',
  Unavailable = 'unavailable'
}

export type PhoneRow = { id: string; name: string; lastUsedAt: number | null };

export type PhoneView = { state: PhoneState; link?: string; phones: PhoneRow[]; joined?: PhoneRow };

export type PhonePort = {
  show: () => Promise<PhoneView>;
  list: () => Promise<PhoneView>;
  remove: (id: string) => Promise<PhoneView>;
  browsersOff: () => Promise<PhoneView>;
  changed: (handle: () => void) => () => void;
};
