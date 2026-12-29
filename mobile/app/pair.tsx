import * as Linking from 'expo-linking';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { PHONE_QR } from '../src/config';
import { PairScreen } from '../src/ui/pair/PairScreen';

export default function Pair() {
  const url = Linking.useURL();
  const { why } = useLocalSearchParams<{ why?: string }>();

  return PHONE_QR ? <PairScreen link={url} why={why} /> : <Redirect href="/" />;
}
