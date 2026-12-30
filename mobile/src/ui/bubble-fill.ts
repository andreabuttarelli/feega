import { createContext, useContext } from 'react';
import { color } from '../theme';

const BubbleFill = createContext<string>(color.input);

export const BubbleFillProvider = BubbleFill.Provider;
export const useBubbleFill = () => ({ backgroundColor: useContext(BubbleFill) });
