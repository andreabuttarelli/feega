export enum AppShell {
  None = 'none',
  Capacitor = 'capacitor',
  Tauri = 'tauri',
  Electron = 'electron',
  Expo = 'expo'
}

export enum Opens {
  Full = 'full',
  Phone = 'phone'
}

export enum Writes {
  Base = 'base',
  Frame = 'frame'
}

type Shell = Exclude<AppShell, AppShell.None>;

type ShellRow = { label: string; styleNote: string | null; packages: string[]; marker: RegExp | null; opens: Opens; writes: Writes; missing: RegExp };

const SHELLS: Record<Shell, ShellRow> = {
  [AppShell.Capacitor]: { label: 'Capacitor', styleNote: null, packages: ['@capacitor/core'], marker: null, opens: Opens.Phone, writes: Writes.Base, missing: /plugin is not implemented on web|UNIMPLEMENTED/ },
  [AppShell.Tauri]: { label: 'Tauri', styleNote: null, packages: ['@tauri-apps/api', '@tauri-apps/cli'], marker: null, opens: Opens.Full, writes: Writes.Frame, missing: /__TAURI|tauri-apps|reading 'invoke'|reading 'transformCallback'/ },
  [AppShell.Electron]: { label: 'Electron', styleNote: null, packages: ['electron', 'electron-vite'], marker: null, opens: Opens.Full, writes: Writes.Frame, missing: /Cannot read properties of undefined|window\.electron|electronAPI|ipcRenderer/ },
  [AppShell.Expo]: { label: 'Expo', styleNote: 'Styles written in StyleSheet are not editable yet. Text and props are.', packages: ['expo'], marker: /^app\.(json|config\.[cm]?[jt]s)$/, opens: Opens.Phone, writes: Writes.Base, missing: /Cannot find native module|requireNativeModule|TurboModuleRegistry|NativeModule|not available on web|not supported on web|isn't supported on web/ }
};

const rowOf = (shell: AppShell): ShellRow | null => (shell === AppShell.None ? null : SHELLS[shell]);

export function shellOf(manifestText: string, files: readonly string[]): AppShell {
  try {
    const { dependencies, devDependencies } = JSON.parse(manifestText) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const declared = new Set(Object.keys({ ...dependencies, ...devDependencies }));
    const found = (Object.entries(SHELLS) as [Shell, ShellRow][]).find(([, row]) => row.packages.some((name) => declared.has(name)) && (!row.marker || files.some((file) => row.marker!.test(file))));

    return found?.[0] ?? AppShell.None;
  } catch {
    return AppShell.None;
  }
}

export const opensOf = (shell: AppShell): Opens => rowOf(shell)?.opens ?? Opens.Full;

export const writesOf = (shell: AppShell): Writes => rowOf(shell)?.writes ?? Writes.Frame;

export function nativeNotice(shell: AppShell, errors: string[]): string | null {
  const row = rowOf(shell);
  if (!row || !errors.some((message) => row.missing.test(message))) {
    return null;
  }

  return `This page uses ${row.label} features that only exist in the app. The rest can be edited here.`;
}

export const styleNotice = (shell: AppShell): string | null => rowOf(shell)?.styleNote ?? null;
