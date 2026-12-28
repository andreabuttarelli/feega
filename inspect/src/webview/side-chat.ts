import { getContext, setContext } from 'svelte';

const KEY = Symbol('side-chat');

export const markSideChat = () => setContext(KEY, true);

export const inSideChat = (): boolean => getContext<boolean>(KEY) ?? false;
