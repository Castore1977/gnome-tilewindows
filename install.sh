#!/usr/bin/env bash
# Build and install TileWindows for GNOME Shell (50 / 51)
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
UUID="tilewindows@enricob"
EXT_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"

cd "$SCRIPT_DIR"

if command -v gnome-extensions >/dev/null 2>&1; then
    echo "==> Packing and installing $UUID via gnome-extensions..."
    bash "$SCRIPT_DIR/scripts/build.sh" install
else
    echo "==> gnome-extensions CLI not found; installing manually to $EXT_DIR..."
    if ! command -v glib-compile-schemas >/dev/null 2>&1; then
        echo "Error: glib-compile-schemas not found. Please install glib2 / libglib2.0-bin." >&2
        exit 1
    fi
    rm -rf "$EXT_DIR"
    mkdir -p "$EXT_DIR/schemas"
    cp -a metadata.json extension.js prefs.js tiler.js LICENSE "$EXT_DIR/"
    cp -a schemas/org.gnome.shell.extensions.tilewindows.gschema.xml "$EXT_DIR/schemas/"
    glib-compile-schemas --strict "$EXT_DIR/schemas/"

    if command -v msgfmt >/dev/null 2>&1 && [[ -f po/it.po ]]; then
        mkdir -p "$EXT_DIR/locale/it/LC_MESSAGES"
        msgfmt po/it.po -o "$EXT_DIR/locale/it/LC_MESSAGES/tilewindows.mo"
    fi

    echo "Installed to $EXT_DIR."
    echo "Log out and back in (Wayland), then enable TileWindows in the GNOME Extensions app."
fi
