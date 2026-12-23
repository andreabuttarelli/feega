export enum AppShell {
  None = 'none',
  Capacitor = 'capacitor',
  Tauri = 'tauri',
  Electron = 'electron'
}

export enum Opens {
  Full = 'full',
  Phone = 'phone'
}

type Shell = Exclude<AppShell, AppShell.None>;

type ShellRow = { label: string; packages: string[]; opens: Opens; missing: RegExp };

const SHELLS: Record<Shell, ShellRow> = {
  [AppShell.Capacitor]: { label: 'Capacitor', packages: ['@capacitor/core'], opens: Opens.Phone, missing: /plugin is not implemented on web|UNIMPLEMENTED/ },
  [AppShell.Tauri]: { label: 'Tauri', packages: ['@tauri-apps/api', '@tauri-apps/cli'], opens: Opens.Full, missing: /__TAURI|tauri-apps|reading 'invoke'|reading 'transformCallback'/ },
  [AppShell.Electron]: { label: 'Electron', packages: ['electron', 'electron-vite'], opens: Opens.Full, missing: /Cannot read properties of undefined|window\.electron|electronAPI|ipcRenderer/ }
};

const rowOf = (shell: AppShell): ShellRow | null => (shell === AppShell.None ? null : SHELLS[shell]);

export function shellOf(manifestText: string): AppShell {
  try {
    const { dependencies, devDependencies } = JSON.parse(manifestText) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    const declared = new Set(Object.keys({ ...dependencies, ...devDependencies }));
    const found = (Object.entries(SHELLS) as [Shell, ShellRow][]).find(([, row]) => row.packages.some((name) => declared.has(name)));

    return found?.[0] ?? AppShell.None;
  } catch {
    return AppShell.None;
  }
}

export const opensOf = (shell: AppShell): Opens => rowOf(shell)?.opens ?? Opens.Full;

export function nativeNotice(shell: AppShell, errors: string[]): string | null {
  const row = rowOf(shell);
  if (!row || !errors.some((message) => row.missing.test(message))) {
    return null;
  }

  return `This page uses ${row.label} features that only exist in the app. The rest can be edited here.`;
}
