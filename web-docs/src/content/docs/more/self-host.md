---
title: Self-host the relay
description: Run the Feega relay on your own server with Docker Compose, Fly, Railway or bare metal, with your own signing key and no Feega account.
sidebar:
  order: 31
---

The relay is the small server that joins a host and the people who open it. You can run your own, so nothing about your team's hosts passes through Feega. It is the same code Feega runs, packaged as a Docker image, and it is Apache-2.0.

You need a server with a public address, a domain, and the ability to point two DNS records at it: `relay.example.com` and `*.relay.example.com`. Each host gets its own address under the wildcard.

## Make a signing key

On any computer with Node:

```bash
npx feega relay key
```

It prints `FEEGA_RELAY_SIGNING_KEY=...` and keeps the key in `~/.feega/relay-key`. The relay accepts only tokens signed with this key. Keep it private: anyone holding it can open every host on that relay. Changing it closes every host and every link at once.

## Docker Compose

On the server, with Docker:

```bash
git clone https://github.com/andreabuttarelli/feega
cd feega
export RELAY_DOMAIN=relay.example.com
export FEEGA_RELAY_SIGNING_KEY=...
docker compose up -d
```

This starts two containers. `feega-relay` is the relay, with its state on a volume. `feega-tls` is Caddy, which serves HTTPS on port 8443 inside the container and is published on 443.

TLS has two modes, chosen with `RELAY_TLS`:

- `acme` (the default) asks Let's Encrypt for a certificate the first time each name is used, only for `RELAY_DOMAIN` and its subdomains. Ports 80 and 443 must reach the server.
- `cert` uses your own certificate. Put `fullchain.pem` and `privkey.pem` in a folder and set `RELAY_CERTS` to it. The certificate must cover `relay.example.com` and `*.relay.example.com`.

Other settings, all optional:

| Variable | What it does |
|---|---|
| `RELAY_PORT` | The public HTTPS port. Default 443. If you change it, also set `VISITOR_BASE=relay.example.com:<port>`. |
| `VISITOR_BASE` | The domain the host addresses live under. Default `RELAY_DOMAIN`. |
| `RELAY_FALLBACK_CAP_BYTES` | Monthly relayed traffic per host before it is slowed. Default 10 GB. |
| `P2P_STUN` | Comma separated STUN servers for direct connections. |

Check it is up: `docker compose ps` should show both containers running.

## Fly

Fly can build the image from the repository. Create the app and a volume, set the key as a secret, deploy, and add the wildcard certificate:

```bash
fly launch --no-deploy --dockerfile relay/Dockerfile --internal-port 8787
fly volumes create relay_data --size 1
fly secrets set RELAY_SIGNING_SECRET=<your key> VISITOR_BASE=relay.example.com WEB_ORIGIN=https://relay.example.com
fly deploy
fly certs add relay.example.com
fly certs add "*.relay.example.com"
```

Mount the volume at `/data` in `fly.toml` (`[mounts]`, `source = "relay_data"`, `destination = "/data"`). Fly terminates TLS, so you do not need the Caddy container. The relay reads the key from `RELAY_SIGNING_SECRET` when you run it without Compose.

## Railway

Create a service from the repository and set `RAILWAY_DOCKERFILE_PATH=relay/Dockerfile`. Add a volume mounted at `/data`, set `PORT=8787`, and set the variables `RELAY_SIGNING_SECRET`, `VISITOR_BASE` and `WEB_ORIGIN` as above. Add `relay.example.com` and `*.relay.example.com` as custom domains. Wildcard domains need a plan that allows them.

## Bare metal

The relay runs on `workerd`, with no Docker. On the server, in a clone of the repository:

```bash
npm ci --prefix relay
npm run build:visitor --prefix relay
cd relay && npx wrangler deploy --dry-run --outdir /opt/feega-relay
cp docker/relay.capnp /opt/feega-relay/relay.capnp
cp /opt/feega-relay/index.js /opt/feega-relay/worker.js
npm install -g workerd
sudo mkdir -p /data
RELAY_SIGNING_SECRET=... VISITOR_BASE=relay.example.com WEB_ORIGIN=https://relay.example.com workerd serve /opt/feega-relay/relay.capnp
```

`workerd` listens on port 8787 without TLS and keeps its state in `/data`. Put a reverse proxy with a wildcard certificate in front of it, such as Caddy or nginx, and keep WebSocket upgrades on.

## Connect a host and let people in

On the computer that runs your app:

```bash
npx feega host --relay wss://relay.example.com --root web
```

With the key present it needs no sign-in. See [Run Feega as a host](/more/run-a-host/) for the key, the service install, `--seal` and revoking. `npx feega host status` prints the host id.

To let a person in, mint a link and send it:

```bash
npx feega relay token --client --sid <host id> --relay wss://relay.example.com --role viewer --name Ada
```

The link opens the host in any browser.

## Point the apps at your relay

- Editor and desktop app: Settings, General, My relay. Enter the address, such as `wss://relay.example.com`. The signing key stays in `FEEGA_RELAY_SIGNING_KEY` or the key file, never in settings.
- Web: Settings, Advanced, Advanced: use my own relay. Paste the link `npx feega relay token --client` prints.
- Phone: Connect, use my relay. Paste the same link.

The link carries the host key after the `#`, so the client checks it is talking to your host and the relay only sees ciphertext.
