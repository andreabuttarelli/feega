---
title: Desktop and mobile app shells
description: Open and edit the web part of Capacitor, Tauri, Electron and Expo apps in Feega.
sidebar:
  order: 9
---

Under the shell, these apps are web projects. Feega runs the web part in the browser, never the native app, and writes your edits to the source as usual.

| Shell | Web part Feega runs | Opens |
|---|---|---|
| Capacitor | The dev server of your web project, for example Vite with React | Phone frame first, at the left |
| Tauri 2 | The `dev` script of your frontend, for example Vite with Svelte. `tauri dev` is not run | Desktop frame |
| Electron with electron-vite | The renderer only, from `electron.vite.config`. The Electron window is not started | Desktop frame |
| Expo | `expo start --web` on Feega's port. Needs `app.json` or `app.config` | Phone frame first, at the left |

## What works

Checked on the official starters: Capacitor with Vite and React, Tauri 2 with Vite and Svelte, electron-vite with React.

- The page shows and a click selects the element.
- Text edits land in the component file. In Electron they land in `src/renderer/src/`.
- Style edits land in the component or in the stylesheet the renderer imports, including `src/renderer/src/assets/main.css`.

## What does not

The native side does not exist in the browser, and Feega does not fake it.

- A page that calls `window.__TAURI_INTERNALS__`, a Capacitor plugin without a web version, or the Electron preload bridge (`window.electron`) throws.
- When it does, the editor shows one line: "This page uses Electron features that only exist in the app. The rest can be edited here." Seen with Electron. Tauri and Capacitor use the same line with their own name, not yet seen on a real page.
- If the throw happens while the page first renders, as in the electron-vite starter, the page stays blank until that call is guarded, for example with `window.electron?.process`.
- In a Capacitor project the phone is the app, so an edit made in the phone frame is written to the base, not to a phone-only variant.

## Expo

Feega runs the web build of an Expo app through react-native-web. It starts the Expo dev server itself, so attaching to a server you already run is declined for Expo.

- If `react-dom`, `react-native-web` or `@expo/metro-runtime` is missing, Feega shows one line with the exact `npx expo install` command and installs nothing.
- With Expo Router, the pages list comes from `app/` or `src/app/`. Groups, `index` and `[param]` are read. `_layout` and `+` files are left out.
- A click selects the element and text edits land in the file, including text written as a literal inside `Text`, `Pressable` and your own components.
- Style edits are not supported yet. Styles written in `StyleSheet.create` are not editable, and the right bar says so.
- Feega adds its source markers while Metro bundles for the web, in development. Nothing is written in your project and native bundles are untouched.
- A page that calls a native-only module throws on web and the editor shows the same line as above, with Expo as the name.
