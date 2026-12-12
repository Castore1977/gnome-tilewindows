import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const SHORTCUTS = [
    ['swap-main', () => _('Swap focused window with main')],
    ['move-to-monitor', () => _('Move focused window to next monitor')],
    ['toggle-float', () => _('Toggle floating')],
    ['toggle-tiling', () => _('Pause / resume tiling')],
    ['focus-left', () => _('Focus left')],
    ['focus-right', () => _('Focus right')],
    ['focus-up', () => _('Focus up')],
    ['focus-down', () => _('Focus down')],
];

export default class TileWindowsPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window._settings = settings;

        const general = new Adw.PreferencesPage({title: _('General'), icon_name: 'view-grid-symbolic'});
        const tiling = new Adw.PreferencesGroup({title: _('Tiling')});
        const enabled = new Adw.SwitchRow({title: _('Tiling enabled')});
        settings.bind('tiling-enabled', enabled, 'active', Gio.SettingsBindFlags.DEFAULT);
        tiling.add(enabled);
        const equalSplit = new Adw.SwitchRow({
            title: _('Equal 50/50 split'),
            subtitle: _('Split screen 50/50 instead of 2/3 and 1/3'),
        });
        settings.bind('equal-split', equalSplit, 'active', Gio.SettingsBindFlags.DEFAULT);
        tiling.add(equalSplit);
        tiling.add(this._spin(settings, 'gap', _('Gap between windows (px)'), 0, 64));
        tiling.add(this._spin(settings, 'animation-duration', _('Animation duration (ms, 0 = off)'), 0, 1000, 10));
        general.add(tiling);

        const border = new Adw.PreferencesGroup({title: _('Focus border')});
        border.add(this._spin(settings, 'border-width', _('Border width (px, 0 = off)'), 0, 16));
        border.add(this._spin(settings, 'border-radius', _('Corner radius (px, 15 = GNOME default)'), 0, 32));
        const accent = new Adw.SwitchRow({title: _('Use system accent color')});
        settings.bind('use-accent-color', accent, 'active', Gio.SettingsBindFlags.DEFAULT);
        border.add(accent);
        border.add(this._colorRow(settings, accent));
        general.add(border);

        const gestures = new Adw.PreferencesGroup({title: _('Gestures')});
        const invertSwipe = new Adw.SwitchRow({title: _('Invert trackpad workspace swipe')});
        settings.bind('invert-workspace-swipe', invertSwipe, 'active', Gio.SettingsBindFlags.DEFAULT);
        gestures.add(invertSwipe);
        const wrapAround = new Adw.SwitchRow({
            title: _('Circular workspace switching'),
            subtitle: _('Wrap around between first and last workspace (keyboard and trackpad)'),
        });
        settings.bind('workspace-wrap-around', wrapAround, 'active', Gio.SettingsBindFlags.DEFAULT);
        gestures.add(wrapAround);
        const switchOnEmpty = new Adw.SwitchRow({
            title: _('Switch away from empty workspace'),
            subtitle: _('When closing the last window, switch to the nearest non-empty workspace'),
        });
        settings.bind('switch-on-empty-workspace', switchOnEmpty, 'active', Gio.SettingsBindFlags.DEFAULT);
        gestures.add(switchOnEmpty);
        general.add(gestures);

        window.add(general);

        const keys = new Adw.PreferencesPage({title: _('Shortcuts'), icon_name: 'preferences-desktop-keyboard-shortcuts-symbolic'});
        const group = new Adw.PreferencesGroup({
            description: _('Super+Arrows swap windows while keeping tiling. Ctrl+Alt+Shift+Arrows move windows between workspaces.'),
        });
        for (const [key, title] of SHORTCUTS)
            group.add(this._shortcutRow(window, settings, key, title()));
        keys.add(group);
        window.add(keys);
    }

    _spin(settings, key, title, min, max, step = 1) {
        const row = Adw.SpinRow.new_with_range(min, max, step);
        row.title = title;
        settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _colorRow(settings, accent) {
        const row = new Adw.ActionRow({title: _('Custom border color')});
        const button = new Gtk.ColorDialogButton({dialog: new Gtk.ColorDialog(), valign: Gtk.Align.CENTER});
        const rgba = new Gdk.RGBA();
        rgba.parse(settings.get_string('border-color'));
        button.rgba = rgba;
        button.connect('notify::rgba', () => settings.set_string('border-color', button.rgba.to_string()));
        row.add_suffix(button);
        accent.bind_property('active', row, 'sensitive',
            GObject.BindingFlags.SYNC_CREATE | GObject.BindingFlags.INVERT_BOOLEAN);
        return row;
    }

    _shortcutRow(window, settings, key, title) {
        const row = new Adw.ActionRow({title, activatable: true});
        const label = new Gtk.ShortcutLabel({
            disabled_text: _('Disabled'), valign: Gtk.Align.CENTER,
            accelerator: settings.get_strv(key)[0] ?? '',
        });
        row.add_suffix(label);
        settings.connect(`changed::${key}`, () => {
            label.accelerator = settings.get_strv(key)[0] ?? '';
        });
        row.connect('activated', () => this._capture(window, title, accel => {
            if (!accel) {
                settings.set_strv(key, []);
            } else if ((key === 'swap-main' || key === 'move-to-monitor') &&
                (accel.endsWith('Return') || accel.endsWith('KP_Enter'))) {
                const base = accel.replace(/(KP_Enter|Return)$/, '');
                settings.set_strv(key, [`${base}Return`, `${base}KP_Enter`]);
            } else {
                settings.set_strv(key, [accel]);
            }
        }));
        return row;
    }

    _capture(parent, title, done) {
        const dialog = new Adw.AlertDialog({
            heading: title,
            body: _('Press the new shortcut. Esc cancels, Backspace disables.'),
        });
        dialog.add_response('cancel', _('Cancel'));
        const ctl = new Gtk.EventControllerKey();
        ctl.connect('key-pressed', (_c, keyval, keycode, state) => {
            const mods = state & Gtk.accelerator_get_default_mod_mask();
            if (!mods && keyval === Gdk.KEY_Escape) {
                dialog.close();
            } else if (!mods && keyval === Gdk.KEY_BackSpace) {
                done('');
                dialog.close();
            } else if (Gtk.accelerator_valid(keyval, mods)) {
                done(Gtk.accelerator_name_with_keycode(null, keyval, keycode, mods));
                dialog.close();
            }
            return Gdk.EVENT_STOP;
        });
        dialog.add_controller(ctl);
        dialog.present(parent);
    }
}
