FROM node:22-slim AS build
WORKDIR /repo
COPY relay/package.json relay/package-lock.json relay/
RUN npm ci --prefix relay
COPY packages packages
COPY relay relay
WORKDIR /repo/relay
RUN npm run build:visitor && npx wrangler deploy --dry-run --outdir /bundle

FROM node:22-slim
ARG WORKERD_VERSION=1.20261119.1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* && npm install -g workerd@${WORKERD_VERSION} && mkdir -p /app /data && chown node:node /data
COPY --from=build /bundle/index.js /app/worker.js
COPY relay/docker/relay.capnp /app/relay.capnp
USER node
ENV FEEGA_TELEMETRY=0 DO_NOT_TRACK=1
VOLUME /data
EXPOSE 8787
ENTRYPOINT ["workerd", "serve", "/app/relay.capnp"]
