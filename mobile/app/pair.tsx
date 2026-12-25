import * as Linking from 'expo-linking';
import { Redirect } from 'expo-router';
import { PHONE_QR } from '../src/config';
import { PairScreen } from '../src/ui/pair/PairScreen';

export default function Pair() {
  const url = Linking.useURL();

  return PHONE_QR ? <PairScreen link={url} /> : <Redirect href="/" />;
}
