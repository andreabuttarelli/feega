---
title: Run Feega as a host
description: Turn any computer with Node into an always-on Feega host your team opens from the browser, paired with a code, with remote access off until you allow it.
sidebar:
  order: 30
---

A host is a computer that runs your app, its dev server and your agents, while you and your team open it from `oh.feega.app` in any browser. It needs only Node 20 or newer. No Docker, no account on that machine other than yours.

## Start a host

On the computer that should host:

```bash
npx feega host --root ~/code/my-app
```

1. The first run signs you in with a short code, the same way `npx feega sign-in --device` does.
2. It prints a pairing code such as `ABCD-2345` and the page to confirm it.
3. Open **Settings**, then **Advanced** (`oh.feega.app/app/hosts`), enter the code under **Add a computer**, and tick **Allow remote access** if your team should be able to open it.

The host appears in the list with its state, version and last seen time. Until you confirm the code, nobody can open it, and until you tick **Allow remote access**, the host stays connected to your account but closed to everyone, you included.

`--name` sets the name on the page (default: the computer name). `--root` can be repeated.

A host keeps its computer awake while an agent works, and with **Stay reachable from my phone** (`feega.agents.stayReachable`) on and the computer plugged in, for as long as it runs. See [Keeping the computer awake](/more/ask-your-agent/#keeping-the-computer-awake).

## Keep it running

```bash
npx feega host install
```

Registers a LaunchAgent on macOS or a systemd user service on Linux that starts the host at login and restarts it if it stops. Run `npx feega host` once first and confirm the code, because pairing needs you. `npx feega host uninstall` removes the service.

`npx feega host status` says whether the host is waiting for its code, paired, or has remote access off.

## What it keeps on the computer

| File | What |
|---|---|
| `~/.feega/host-key.json` | The key that proves this computer, readable only by you. It never leaves the computer. |
| `~/.feega/host.json` | The host id, name, the relay it connects to, the project folders and what agents may do. |

The host connects out to the relay. Nothing listens on your network, so no port needs opening.

## Who can open it

Members of your team open the host from the Hosts page according to their team role: viewers see it, developers edit. On the Hosts page the owner can turn **team sharing** off for a host, so only the owner opens it, and can turn **remote access** off at any time. The owner and team admins can revoke a host.

## Chat from the Feega app

With remote access on, the account that owns the host can chat with its agents from the Feega mobile app, away from home. The host checks with the server that the account on the phone is its owner. Teammates, editors and org admins open the host as before and never see its chats. Turning remote access off, or revoking the host, ends the phone's connection within a minute.

## Revoke

```bash
npx feega host revoke
```

Revokes the host in your account, disconnects everyone at once, removes the service and deletes the key. You can also revoke it from the Hosts page. A host that nobody has heard from for 30 days is revoked automatically.

## Use your own relay

`--relay wss://my.relay:8443/host` connects to a relay you run yourself instead of the Feega one.

With your own relay no account is needed. The relay trusts tokens signed with one key:

```bash
npx feega relay key
```

prints `FEEGA_RELAY_SIGNING_KEY=...` for your relay and keeps the key in `~/.feega/relay-key`. With that key present, `npx feega host --relay wss://my.relay:8443 --root web` skips sign-in and pairing and keeps its own token fresh. To let a person in, mint a link and send it to them:

```bash
npx feega relay token --client --sid <host id> --relay wss://my.relay:8443 --role viewer --name Ada --ttl 86400
```

`npx feega relay token --host` prints a host token and a new host id. `npx feega host revoke` on a self-hosted host only removes it from this computer. To close it on the relay for good, change the relay's signing key.

## What the relay can and cannot see

The editing conversation between a client and your host is sealed end to end, by default. At the start the client and the host agree a key with X25519, and the host signs that exchange with its own key, so a relay in the middle cannot swap in its own. Every message after that is sealed with XChaCha20-Poly1305, and the relay only forwards ciphertext. The Feega phone app speaks protocol 2 instead: ChaCha20-Poly1305 with one key per direction and a counter nonce, which the host answers alongside protocol 1. The client learns the host key when it attaches, in the part of the address after the `#`, which browsers never send to a server.

A sealed host refuses clients that do not seal. To also serve them:

```bash
npx feega host --allow-unsealed
```

The choice is kept in `~/.feega/host.json`. A link made with `npx feega relay token --client` carries the host key when you make it on the host's own computer, or when you pass `--host-key`.

What stays TLS-only: the preview of your running app (its pages, scripts, images and its own websocket) goes through the relay as ordinary HTTPS. The relay terminates TLS, so it can see that traffic. Sealing it would mean re-routing every request of the app through the browser's service worker and the encrypted channel, and a browser opened on a page served by the relay cannot prove that the relay served it honestly. Run your own relay if the preview must not leave your infrastructure, or use a direct connection, which does not pass through the relay at all.
