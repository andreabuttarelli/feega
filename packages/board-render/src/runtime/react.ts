import * as react from 'react';
import * as jsx from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';

Object.assign(((window as any).__feegaLibs ??= {}), { react, 'react/jsx-runtime': jsx, 'react-dom/client': { createRoot } });
