import { env } from '$env/dynamic/private';
import { supabasePictures } from './picture-store-db';
import { chatsDb } from './service-db';

export const pictureKey = (): string | undefined => env.CLOUD_CHATS_KEY || undefined;

export const pictureStore = () => supabasePictures(chatsDb());
