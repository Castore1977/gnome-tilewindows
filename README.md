# TileWindows for GNOME Shell

> **[Leggi in Italiano](README.it.md)** | **Platform:** Linux — GNOME Shell 50 / 51 (Wayland & X11) | **License:** GPL-3.0-or-later

**Direct Downloads (Latest Release):**
- **[Download Extension Package (`.zip`)](https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/tilewindows@enricob.shell-extension.zip)**
- **[Download Complete Manual — English (PDF)](https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/Manual_EN.pdf)**
- **[Scarica Manuale Completo — Italiano (PDF)](https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/Manuale_IT.pdf)**
- **[All Release Assets](https://github.com/Castore1977/gnome-tilewindows/releases/latest)**

---

A lightweight, predictable **Master/Stack tiling extension** for **GNOME Shell 50 & 51** with native GTK4/Libadwaita preferences, Italian localization, smooth animations, accent-colored focus border, and workspace gesture controls.

## Key Features

- **Master/Stack Layout (max 3 windows per workspace):**
  - **1 window:** full usable area (with configurable gap).
  - **2 windows:** 2/3 left (**Main**) + 1/3 right (**Stack**), with an optional **50/50 equal split** toggle in Preferences.
  - **3 windows:** 2/3 left (**Main**) + 1/3 right split vertically (top/bottom) — or 50/50 when equal split is enabled — adapting automatically to tall minimum-height apps.
  - **4th window overflow:** automatically opens on a new or empty workspace (and respects GNOME's `workspaces-only-on-primary`, overflowing from a full secondary monitor to the primary monitor).
- **Multi-Monitor Support:** Independent tiling per monitor, seamless drag-and-drop between monitors (opening full-tile on an empty monitor), `Ctrl+Alt+Return` shortcut to move the focused window to the next monitor, and cross-monitor directional focus (`Super+Alt+Arrows`).
- **Drag & Drop Swap:** Drag a tiled window onto another tiled window on the same workspace to swap them.
- **Focus Border:** Configurable width (`0–16 px`) and corner radius (`0–32 px`, default `15 px` matching GNOME/Libadwaita windows), synced automatically with your GNOME system accent color or a custom color.
- **Smooth Animations:** Configurable `Clutter` transition duration (`0–1000 ms`, or `0` to disable).
- **Workspace Gestures:** Optional inverted trackpad workspace swipe and circular workspace wrap-around (keyboard & trackpad).
- **Layout Persistence:** Restores your tiled layout across screen lock and standby.
- **Full Keyboard Control:** Customizable shortcuts in the native GNOME Preferences window (`Super+Return` / `Super+KP_Enter`, `Ctrl+Alt+Return` / `Ctrl+Alt+KP_Enter`, `Super+Arrows`, `Super+Alt+Arrows`, `Super+Shift+F`, `Super+Shift+T`).

---

## Documentation

Read directly on GitHub or download the printable **PDF Manuals** above:

- **English:** [Installation Guide](docs/en/installation.md) · [User Guide](docs/en/user-guide.md)
- **Italiano:** [Guida all'Installazione](docs/it/installazione.md) · [Guida all'Uso](docs/it/guida-uso.md)

---

## Quick Start (Linux / GNOME Shell 50–51)

### Option 1 — Install the Ready-Made `.zip` (Fastest)
```bash
curl -LO https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/tilewindows@enricob.shell-extension.zip
gnome-extensions install --force tilewindows@enricob.shell-extension.zip
```
Then **log out and back in** (required on Wayland) and run:
```bash
gnome-extensions enable tilewindows@enricob
```

### Option 2 — Build & Install from Source
```bash
git clone https://github.com/Castore1977/gnome-tilewindows.git
cd gnome-tilewindows
./install.sh
```
Then log out/in (Wayland) and enable it:
```bash
gnome-extensions enable tilewindows@enricob
```

### Uninstall
```bash
./uninstall.sh
```
