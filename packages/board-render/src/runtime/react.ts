import * as react from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server.browser';

Object.assign(((globalThis as any).__feegaLibs ??= {}), { react, 'react/jsx-runtime': jsx, 'react-dom/server': { renderToStaticMarkup } });
