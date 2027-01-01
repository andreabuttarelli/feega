---
title: Desktop app (beta)
description: Install the Feega desktop app on macOS, Windows or Linux, and what it does.
sidebar:
  order: 4
---

The desktop app runs Feega without an editor. Open a project folder and Feega starts its dev server and the editor in a tab.

It is a beta. The macOS build is signed and notarized. The Windows build is not signed yet. Download any build from the [download page](https://www.feega.app/download).

## Install from the terminal

```bash
curl -fsSL https://www.feega.app/install | sh
```

The script downloads the right build for your Mac (Apple silicon or Intel), replaces `/Applications/Feega.app` (or `~/Applications/Feega.app` if `/Applications` is not writable), and opens it. A running Feega is quit first.

On Linux the script saves the AppImage as `~/.local/bin/feega`.

## Install on macOS

Download the dmg for your Mac from the [download page](https://www.feega.app/download):

- Apple silicon: `Feega-mac-arm64.dmg`
- Intel: `Feega-mac-x64.dmg`

Open it and drag Feega to Applications.

The first time you open a project in Documents, Desktop or Downloads, macOS asks if Feega can open that folder. The Tauri build waits for your answer and says so. If you answered no, allow it in **System Settings > Privacy & Security > Files and Folders**, then try again.

## Install on Windows

Download `Feega-win-x64.exe` from the [download page](https://www.feega.app/download) and run it. Windows may show "Windows protected your PC": click **More info**, then **Run anyway**.

## Install on Linux

On Ubuntu, Debian and other distributions with apt, download `Feega-linux-x64.deb` from the [download page](https://www.feega.app/download) and install it:

```bash
sudo apt install ./Feega-linux-x64.deb
```

Feega appears in your apps. The package also sets up the sandbox that Ubuntu 24.04 and newer require.

On other distributions, download `Feega-linux-x64.AppImage`, then:

```bash
chmod +x Feega-linux-x64.AppImage && ./Feega-linux-x64.AppImage
```

### If the AppImage does not start

| Message | Fix |
|---|---|
| `dlopen(): error loading libfuse.so.2` | Install FUSE 2: `sudo apt install libfuse2t64`, or `libfuse2` on Ubuntu 22.04 and older. |
| `The SUID sandbox helper binary was found, but is not configured correctly` | Ubuntu 24.04 and newer block the sandbox of AppImages. Install the `.deb` instead. |

## Using it

- **First launch.** You choose a project from the start screen, and the agent of that project welcomes you. See [The first opening](/getting-started/first-opening/).
- **Start screen.** With no tab open you see **open a folder** and **new project**. The plus in the rail lists your recent projects. An account is optional. See [Start a new project](/getting-started/new-project/).
- **Node.js.** The app needs Node.js 20 or newer and npm. At launch it reads your shell's `PATH` and adds the usual tool folders (Homebrew, nvm, Volta, `PNPM_HOME`, bun and others), so tools are found even when you open the app from the Dock. If Node.js is missing it shows an **Install Node.js** link and **Check again**. The Tauri build does not ask: with no Node.js 20 or newer on your Mac it downloads one from nodejs.org, checks it, and keeps it in its own data folder. Your system and your `PATH` do not change, and a Node.js you install later is used first. This needs macOS 13.5 or newer. Most projects open while it downloads. If the download fails, Feega tries again when the network is back.
- **AI agents.** The AI chat starts the agents installed on your machine, and downloads their adapters into the app's data folder.
- **Tabs per folder.** Add a folder with the plus button, or drag folders from your file manager onto the window (macOS only in the Tauri build). Each folder gets its own tab with its own dev server and editor. The tab bar shows the tabs of every open project grouped by project, with each project's favicon.
- **Monorepos.** If a folder holds several apps, the tab asks which one to open.
- **Sign in.** Sign in from the account chip to use your Feega account, or continue without one.
- **Updates.** When a new version is downloaded, a panel says "Feega <version> is ready". Press **restart now**, or **later** to hide it until the next launch. The "update ready, restart" button stays at the top of the chat, or next to publish when the canvas is widened. With automatic updates off, the panel offers **update** instead. If an update fails, a small row offers **retry**. On a Mac with version 0.10.2 or older, a second update can fail every time with "The update failed". Open Feega in VS Code or run `npx feega` once, version 0.11 or newer: it repairs the update, then press **retry**. Or install the new version once by hand, from the [download page](https://www.feega.app/download) or with `curl -fsSL https://www.feega.app/install | sh`. Your projects and settings stay.
- **Settings.** Open them with Cmd+, or from **Settings** in the Feega menu:

| Setting | Meaning |
|---|---|
| Editor port | Auto, or a custom port for the first editor. More tabs take the next free one. |
| Open last projects on launch | On by default. Reopens the folders that were open when you quit, in the same order, with the same tab active. A folder that no longer exists is skipped. |
| Feega Cloud (beta) | Off by default. Also in the Feega menu. Applies to editors opened after you change it. |

The same page lists the editor settings under General, Dev server, AI agents and Notifications. They are the settings of the Feega menu, stored once for every project opened in the desktop app, so a change here or in the editor is the same value. **Anonymous usage counts** is one of them. See [Privacy](/more/privacy/).
