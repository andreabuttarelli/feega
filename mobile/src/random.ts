import * as Crypto from 'expo-crypto';
import { installRandom } from './install-random';

installRandom(globalThis as never, Crypto.getRandomValues as never);
