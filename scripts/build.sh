#!/usr/bin/env bash
# Usage: scripts/build.sh [install]
set -euo pipefail
cd "$(dirname "$0")/.."

for f in *.js; do node --check "$f"; done
glib-compile-schemas --strict --dry-run schemas/

gnome-extensions pack --force \
    --extra-source=tiler.js \
    --podir=po \
    --out-dir=.

if [[ "${1:-}" == "install" ]]; then
    gnome-extensions install --force tilewindows@enricob.shell-extension.zip
    echo "Installed. Log out/in (Wayland), then: gnome-extensions enable tilewindows@enricob"
fi
