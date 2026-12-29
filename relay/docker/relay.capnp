using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (name = "relay", worker = .relay),
    (name = "state", disk = (path = "/data", writable = true))
  ],
  sockets = [
    (name = "http", address = "*:8787", http = (), service = "relay")
  ]
);

const relay :Workerd.Worker = (
  modules = [(name = "worker.js", esModule = embed "worker.js")],
  compatibilityDate = "2026-04-07",
  durableObjectNamespaces = [(className = "Session", uniqueKey = "feega-relay-session", enableSql = true), (className = "BoardRoom", uniqueKey = "feega-relay-board", enableSql = true)],
  durableObjectStorage = (localDisk = "state"),
  bindings = [
    (name = "SESSION", durableObjectNamespace = "Session"),
    (name = "BOARD", durableObjectNamespace = "BoardRoom"),
    (name = "RELAY_SIGNING_SECRET", fromEnvironment = "RELAY_SIGNING_SECRET"),
    (name = "RELAY_SIGNING_KID", fromEnvironment = "RELAY_SIGNING_KID"),
    (name = "RELAY_SIGNING_SECRET_PREVIOUS", fromEnvironment = "RELAY_SIGNING_SECRET_PREVIOUS"),
    (name = "RELAY_SIGNING_KID_PREVIOUS", fromEnvironment = "RELAY_SIGNING_KID_PREVIOUS"),
    (name = "VISITOR_BASE", fromEnvironment = "VISITOR_BASE"),
    (name = "WEB_ORIGIN", fromEnvironment = "WEB_ORIGIN"),
    (name = "P2P_STUN", fromEnvironment = "P2P_STUN"),
    (name = "RELAY_FALLBACK_CAP_BYTES", fromEnvironment = "RELAY_FALLBACK_CAP_BYTES"),
    (name = "RELAY_THROTTLE_BYTES_PER_S", fromEnvironment = "RELAY_THROTTLE_BYTES_PER_S")
  ]
);
