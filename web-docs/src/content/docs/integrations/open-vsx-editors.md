---
title: Windsurf, Trae and VSCodium
description: Install the Feega extension in editors that use Open VSX instead of the Visual Studio Marketplace.
sidebar:
  order: 19
---

Windsurf, Trae and VSCodium do not use the Visual Studio Marketplace. Feega is published on
[Open VSX](https://open-vsx.org/extension/AndreaButtarelli/feega), where they look.

## Windsurf and VSCodium

Open the Extensions view, search for **Feega** and install. In VSCodium, or from a terminal:

```bash
codium --install-extension AndreaButtarelli.feega
```

## Trae

If Trae does not list Feega in its Extensions view, download the `.vsix` for your platform from the
Open VSX page (for example `darwin-arm64`, `win32-x64` or `linux-x64`) and run **Extensions: Install from VSIX...** in the command palette.

## Then

Open your project, then the Feega panel. See [Install](/getting-started/install/).
