# Installation Guide (Linux — GNOME Shell 50 / 51)

This guide explains how to install, enable, update, and uninstall **TileWindows** (`tilewindows@enricob`) on **GNOME Shell 50 and 51**.

> **Platform note:** TileWindows is a native **GNOME Shell** extension and runs on **Linux only** (Wayland and X11).

---

## 1. Prerequisites

- **GNOME Shell 50 or 51** (check with `gnome-shell --version`)
- **For installing the ready-made `.zip`:** `gnome-extensions` CLI (included with GNOME Shell)
- **For building from source:** `gnome-extensions`, `glib-compile-schemas` (`glib2`), `msgfmt` (`gettext`), and `node` (used by `scripts/build.sh` for syntax verification)

---

## 2. Installation Methods

### Method A — Install the Ready-Made `.zip` from GitHub Releases (Recommended)

1. Download `tilewindows@enricob.shell-extension.zip` from the **[Latest Release](https://github.com/Castore1977/gnome-tilewindows/releases/latest)** (or directly via `curl`):

   ```bash
   curl -LO https://github.com/Castore1977/gnome-tilewindows/releases/latest/download/tilewindows@enricob.shell-extension.zip
   ```

2. Install the package:

   ```bash
   gnome-extensions install --force tilewindows@enricob.shell-extension.zip
   ```

3. **Restart GNOME Shell:**
   - **Wayland (default):** Log out of your desktop session and log back in.
   - **X11:** Press `Alt+F2`, type `r`, and press `Enter`.

4. Enable the extension:

   ```bash
   gnome-extensions enable tilewindows@enricob
   ```

   *(Alternatively, open the **GNOME Extensions** or **Extension Manager** app and toggle **TileWindows** on.)*

---

### Method B — Build & Install from Source

```bash
git clone https://github.com/Castore1977/gnome-tilewindows.git
cd gnome-tilewindows
./install.sh
```

Then log out and back in (Wayland) and run:

```bash
gnome-extensions enable tilewindows@enricob
```

---

## 3. Verifying the Installation

```bash
gnome-extensions info tilewindows@enricob
```

You should see `State: ACTIVE` (or `ENABLED`). To open the graphical preferences window directly from the terminal:

```bash
gnome-extensions prefs tilewindows@enricob
```

---

## 4. Updating

To update to a newer release:

```bash
# If installed from source:
cd gnome-tilewindows
git pull
./install.sh
```

Or re-run Method A with the latest `.zip` using `--force`, then log out and log back in (Wayland).

---

## 5. Uninstallation

```bash
# Using the repository script:
./uninstall.sh

# Or directly via gnome-extensions CLI:
gnome-extensions disable tilewindows@enricob
gnome-extensions uninstall tilewindows@enricob
```
