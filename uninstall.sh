#!/usr/bin/env bash
# Uninstall TileWindows for GNOME Shell
set -euo pipefail

UUID="tilewindows@enricob"
EXT_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"

if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions disable "$UUID" 2>/dev/null || true
    gnome-extensions uninstall "$UUID" 2>/dev/null || true
fi

if [[ -d "$EXT_DIR" ]]; then
    rm -rf "$EXT_DIR"
fi

echo "TileWindows ($UUID) uninstalled."
