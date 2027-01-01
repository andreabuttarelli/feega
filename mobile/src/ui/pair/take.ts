import { isPhonePageLink } from '../../transport/pair-flow';

export enum TakeAction {
  Attach = 'attach',
  Join = 'join',
  SignIn = 'sign-in'
}

export const takeActionOf = (text: string, web: string, signedIn: boolean): TakeAction => {
  if (!isPhonePageLink(text, web)) {
    return TakeAction.Attach;
  }

  return signedIn ? TakeAction.Join : TakeAction.SignIn;
};

export enum JoinEnd {
  Home = 'home',
  Stay = 'stay'
}

export const joinEndOf = (connected: boolean): JoinEnd => (connected ? JoinEnd.Home : JoinEnd.Stay);
