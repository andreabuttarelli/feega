import { describe, expect, it } from 'vitest';
import { AppShell, Opens, Writes, nativeNotice, opensOf, styleNotice, shellOf, writesOf } from './app-shell';

const manifest = (dependencies: Record<string, string>) => JSON.stringify({ dependencies });

const NO_FILES: string[] = [];

describe('shellOf', () => {
  it.each([
    ['@capacitor/core', AppShell.Capacitor],
    ['@tauri-apps/api', AppShell.Tauri],
    ['electron-vite', AppShell.Electron]
  ])('knows %s', (name, shell) => {
    expect(shellOf(manifest({ [name]: '1.0.0' }), NO_FILES)).toBe(shell);
  });

  it('knows a shell declared as a dev dependency', () => {
    expect(shellOf(JSON.stringify({ devDependencies: { electron: '41.0.0' } }), NO_FILES)).toBe(AppShell.Electron);
  });

  it.each([['app.json'], ['app.config.js'], ['app.config.ts']])('knows Expo with %s', (file) => {
    expect(shellOf(manifest({ expo: '~54.0.0' }), [file, 'package.json'])).toBe(AppShell.Expo);
  });

  it('does not take expo for a shell without app.json or app.config', () => {
    expect(shellOf(manifest({ expo: '~54.0.0' }), ['package.json'])).toBe(AppShell.None);
  });

  it('leaves a plain web project alone', () => {
    expect(shellOf(manifest({ react: '19.0.0' }), NO_FILES)).toBe(AppShell.None);
    expect(shellOf('not json', NO_FILES)).toBe(AppShell.None);
  });
});

describe('opensOf', () => {
  it('opens a Capacitor app on the phone first', () => {
    expect(opensOf(AppShell.Capacitor)).toBe(Opens.Phone);
  });

  it('opens an Expo app on the phone first', () => {
    expect(opensOf(AppShell.Expo)).toBe(Opens.Phone);
  });

  it('opens every other project full', () => {
    expect([AppShell.None, AppShell.Tauri, AppShell.Electron].map(opensOf)).toEqual([Opens.Full, Opens.Full, Opens.Full]);
  });
});

describe('writesOf', () => {
  it('writes a Capacitor edit to the base, since the phone is the app', () => {
    expect(writesOf(AppShell.Capacitor)).toBe(Writes.Base);
  });

  it('writes an Expo edit to the base, since the phone is the app', () => {
    expect(writesOf(AppShell.Expo)).toBe(Writes.Base);
  });

  it('follows the frame in every other project', () => {
    expect([AppShell.None, AppShell.Tauri, AppShell.Electron].map(writesOf)).toEqual([Writes.Frame, Writes.Frame, Writes.Frame]);
  });
});

describe('nativeNotice', () => {
  const SAYS = (label: string) => `This page uses ${label} features that only exist in the app. The rest can be edited here.`;

  it.each([
    [AppShell.Tauri, "Unhandled rejection: Cannot read properties of undefined (reading 'invoke')", 'Tauri'],
    [AppShell.Tauri, 'x (/node_modules/.vite/deps/@tauri-apps_api_core.js:12)', 'Tauri'],
    [AppShell.Electron, "Cannot read properties of undefined (reading 'process') (/src/components/Versions.tsx:4)", 'Electron'],
    [AppShell.Capacitor, 'Unhandled rejection: "Camera" plugin is not implemented on web', 'Capacitor'],
    [AppShell.Expo, "Cannot find native module 'ExpoSecureStore'", 'Expo'],
    [AppShell.Expo, 'Invariant Violation: TurboModuleRegistry.getEnforcing(...): NativeModule not found', 'Expo']
  ])('names %s when the page throws on its native side', (shell, message, label) => {
    expect(nativeNotice(shell, [message])).toBe(SAYS(label));
  });

  it('stays quiet for an error that is not about the shell', () => {
    expect(nativeNotice(AppShell.Tauri, ['x is not defined'])).toBeNull();
    expect(nativeNotice(AppShell.Capacitor, [])).toBeNull();
  });

  it('stays quiet in a plain web project', () => {
    expect(nativeNotice(AppShell.None, ["Cannot read properties of undefined (reading 'invoke')"])).toBeNull();
  });
});

describe('styleNotice', () => {
  it('tells Expo apps that stylesheet styles are not editable yet', () => {
    expect(styleNotice(AppShell.Expo)).toBe('Styles written in StyleSheet are not editable yet. Text and props are.');
  });

  it('stays silent for the other shells', () => {
    expect([AppShell.None, AppShell.Capacitor, AppShell.Tauri, AppShell.Electron].map(styleNotice)).toEqual([null, null, null, null]);
  });
});
