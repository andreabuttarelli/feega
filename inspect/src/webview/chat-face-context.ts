import { getContext, setContext } from 'svelte';

const KEY = Symbol('chat-face');

export type ChatFaceSeed = () => string | null;

export const provideChatFace = (seed: ChatFaceSeed) => setContext(KEY, seed);

export const chatFaceSeed = (): ChatFaceSeed => getContext<ChatFaceSeed>(KEY) ?? (() => null);
