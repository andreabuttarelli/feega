import { parsePairing } from '../../transport/host-pair';
import { isPhonePageLink } from '../../transport/pair-flow';

export enum TakeAction {
  Attach = 'attach',
  Join = 'join',
  Pair = 'pair',
  SignIn = 'sign-in'
}

export enum CodeSource {
  Scan = 'scan',
  Link = 'link'
}

export const takeActionOf = (text: string, web: string, signedIn: boolean, from: CodeSource): TakeAction => {
  if (from === CodeSource.Scan && parsePairing(text)) {
    return TakeAction.Pair;
  }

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
