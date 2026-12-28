#!/bin/sh
set -e
H=$(cd "$(dirname "$0")" && pwd); R=$(cd "$H/../.." && pwd)
B="$H/preview/build"; D="$B/dist"
rm -rf "$B"; mkdir -p "$B/app/src/kit" "$D"
cp "$R"/svelte-blood/kit/ui/*.blood "$B/app/src/kit/"
for f in "$R"/feega/src/mobile*.blood; do cp "$f" "$B/app/src/"; done
cp "$R/feega/src/icons.blood" "$R/feega/src/brand.blood" "$B/app/src/"
cp "$H/preview/states.blood" "$H/preview/web_main.blood" "$B/app/src/"
cat > "$B/app/package.blood" <<'PKG'
Package {
    name: "app"
    deps: [
        Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] },
        Dep { name: "webhost", source: .Path { path: "../uiweb" } },
    ]
    ffi: Ffi { symbols: ["open_surface", "close_surface", "step_surface", "surface_dark", "edit_surface", "read_surface_*"] }
}
PKG
cp -R "$R/svelte-blood/targets/web/uiweb" "$B/uiweb"
cp -R "$R/svelte-blood/targets/web/host/." "$D/"
cp "$R/svelte-blood/targets/web/index.html" "$D/index.html"
echo 'Workspace { members: ["app", "uiweb"] }' > "$B/workspace.blood"
cd "$B"
[ -f package.lock ] || blood pkg lock --offline >/dev/null 2>&1 || true
blood build app --cdylib --target wasm32-unknown-unknown -o "$D/surface.wasm"
