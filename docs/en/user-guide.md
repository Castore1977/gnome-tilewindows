# User Guide

This guide covers daily usage, keyboard shortcuts, graphical preferences, and troubleshooting for **TileWindows** on **GNOME Shell 50 / 51**.

---

## 1. Master/Stack Tiling Behavior

TileWindows manages up to **3 tiled windows per workspace** with zero manual split trees to maintain:

- **1 window:** Fills the entire usable work area (respecting the configured gap).
- **2 windows:** Left **Main** column (**2/3** width) + right **Stack** column (**1/3** width). Enable **Equal 50/50 split** in Preferences to split the screen evenly (**50% / 50%**); changes apply immediately across all workspaces.
- **3 windows:** Left **Main** column (**2/3** width by default, or **50%** with **Equal 50/50 split** enabled) + right **Stack** split vertically (top/bottom). If one of the stacked apps has a large minimum height, TileWindows automatically adapts the split ratio so nothing clips off-screen.
- **4th window (Overflow):** Automatically moved to an empty workspace or opens a new workspace.
- **Drag & Drop Swap:** Grab any tiled window with the mouse and drop it onto another tiled window on the same workspace to swap their positions.
- **Maximized & Dialog Windows:** Normal maximized apps (such as browsers) are smoothly unmaximized and tiled automatically; modal dialogs and non-tileable utility popups stay floating.
- **Lock / Standby Persistence:** Your tiled arrangement is saved in `saved-state` and restored automatically after unlocking the screen or waking from standby.

---

## 2. Keyboard Shortcuts

You can customize shortcuts in **GNOME Extensions → TileWindows → Preferences → Shortcuts** (or run `gnome-extensions prefs tilewindows@enricob`):

| Shortcut | Action |
| :--- | :--- |
| `Super + Return` / `Super + KP_Enter` | Swap focused window with the Main window |
| `Super + Arrows` | Swap windows while keeping tiling active |
| `Super + Alt + Left / Right / Up / Down` | Move focus in the chosen direction |
| `Super + Shift + F` | Toggle floating mode on the focused window |
| `Super + Shift + T` | Pause / Resume automatic tiling |
| `Ctrl + Alt + Shift + Arrows` | Move focused window between workspaces |

> **Tip:** In the Preferences window, click any shortcut row to record a new key combination. Press **Esc** to cancel, or **Backspace** to disable that shortcut.

---

## 3. Graphical Preferences

Open preferences via the **GNOME Extensions** app or with `gnome-extensions prefs tilewindows@enricob`.

### General Tab — Tiling
| Option | Default | Description |
| :--- | :---: | :--- |
| **Tiling enabled** | `On` | Globally enables or pauses automatic tiling |
| **Equal 50/50 split** | `Off` | Splits the screen 50/50 instead of the default 2/3 and 1/3 layout |
| **Gap between windows (px)** | `8 px` | Space around and between tiled windows (`0–64 px`) |
| **Animation duration (ms)** | `150 ms` | Smooth transition duration (`0–1000 ms`, `0` = off) |

### General Tab — Focus Border
| Option | Default | Description |
| :--- | :---: | :--- |
| **Border width (px)** | `3 px` | Highlight border thickness around the active window (`0–16 px`, `0` = off) |
| **Corner radius (px)** | `15 px` | Inner corner radius matching window corners (`0–32 px`, `15 px` = GNOME/Libadwaita default) |
| **Use system accent color** | `On` | Automatically matches GNOME's system accent color |
| **Custom border color** | `#3584e4` | Custom color picker (active when system accent color is turned off) |

### General Tab — Gestures
| Option | Default | Description |
| :--- | :---: | :--- |
| **Invert trackpad workspace swipe** | `Off` | Reverses horizontal trackpad workspace swipe direction |
| **Circular workspace switching** | `Off` | Wraps around between the first and last workspace (keyboard & trackpad) |
| **Switch away from empty workspace** | `On` | Switches to the nearest non-empty workspace when closing the last window |

---

## 4. Troubleshooting

| Issue | Solution |
| :--- | :--- |
| **Extension does not appear right after installing on Wayland** | GNOME Shell on Wayland only loads newly installed extensions after a full **log out and log back in**. |
| **Extension fails to enable due to version mismatch** | Check `gnome-shell --version`. TileWindows officially declares support for GNOME Shell **50** and **51** in `metadata.json`. |
| **Check live extension logs** | Run `journalctl -f -o cat /usr/bin/gnome-shell` in a terminal to inspect any runtime messages. |
| **Reset all TileWindows settings to defaults** | Run `dconf reset -f /org/gnome/shell/extensions/tilewindows/` in your terminal. |
