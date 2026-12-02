import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import {Tiler} from './tiler.js';

export default class TileWindowsExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._tiler = new Tiler(this._settings);
    }

    disable() {
        this._tiler.destroy();
        this._tiler = null;
        this._settings = null;
    }
}
