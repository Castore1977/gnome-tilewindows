import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const MAX_TILES = 3;
const KEYS = ['swap-main', 'toggle-float', 'toggle-tiling', 'move-to-monitor',
    'focus-left', 'focus-right', 'focus-up', 'focus-down'];
const BUILTIN_MOVES = [
    ['toggle-tiled-left', 'left'],
    ['toggle-tiled-right', 'right'],
    ['maximize', 'up'],
    ['unmaximize', 'down'],
];
const FLOAT_TYPES = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG,
    Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY];
const MINSIZE_CHECK_MS = 150;
const WORKAREA_DEBOUNCE_MS = 150;
const SAVE_DEBOUNCE_MS = 300;
const EMPTY_WS_DELAY_MS = 80;
const VERIFY_TRIES = 6;
const MIN_STACK_HEIGHT = 150;
const MIN_COL_WIDTH = 400;
const MIN_WINDOW_DIM = 10;
const IGNORED_APPS = new Set([
    'io.github.bugaevc.wl-clipboard',
    'wl-clipboard',
    'wl-copy',
    'wl-paste',
]);
const DEBUG = GLib.getenv('TILEWINDOWS_DEBUG') === '1';

function sameRect(a, b) {
    return Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 &&
        Math.abs(a.width - b.width) <= 2 && Math.abs(a.height - b.height) <= 2;
}

// n = 1: full; n = 2: 2/3 | 1/3 (or 50/50); n = 3: main | (right top, right bottom)
function layout(a, n, g, minH = null, equalSplit = false, minW = null) {
    const x = a.x + g, y = a.y + g, w = a.width - 2 * g, h = a.height - 2 * g;
    if (n === 1)
        return [{x, y, width: w, height: h}];
    let mw = Math.round((w - g) * (equalSplit ? 0.5 : 2 / 3));
    let sw = w - mw - g;
    if (minW) {
        const [mMain, mSide] = minW;
        if (mSide > sw && w - mSide - g >= Math.max(MIN_COL_WIDTH, mMain)) {
            sw = mSide;
            mw = w - sw - g;
        } else if (mMain > mw && w - mMain - g >= Math.max(MIN_COL_WIDTH, mSide)) {
            mw = mMain;
            sw = w - mw - g;
        }
    }
    const sx = x + mw + g;
    const rects = [{x, y, width: mw, height: h}];
    if (n === 2) {
        rects.push({x: sx, y, width: sw, height: h});
    } else {
        let h1 = Math.round((h - g) / 2);
        let h2 = h - h1 - g;
        if (minH) {
            const [m1, m2] = minH;
            if (m1 > h1 && h - m1 - g >= MIN_STACK_HEIGHT) {
                h1 = m1;
                h2 = h - h1 - g;
            } else if (m2 > h2 && h - m2 - g >= MIN_STACK_HEIGHT) {
                h2 = m2;
                h1 = h - h2 - g;
            }
        }
        rects.push({x: sx, y, width: sw, height: h1},
            {x: sx, y: y + h1 + g, width: sw, height: h2});
    }
    return rects;
}

export class Tiler {
    constructor(settings) {
        this._settings = settings;
        this._mutterSettings = new Gio.Settings({schema_id: 'org.gnome.mutter'});
        // Map<Meta.Workspace | null, Map<number, Meta.Window[]>>
        // wsKey === null represents a secondary monitor when workspaces-only-on-primary is true.
        this._lists = new Map();
        this._floating = new Set();
        this._winIds = new Map();     // Meta.Window -> signal ids
        this._clones = new Map();     // Meta.Window -> Clutter.Clone
        this._targets = new Map();    // Meta.Window -> target rect
        this._origRects = new Map();  // Meta.Window -> initial {width, height} before tiling
        this._minH = new Map();       // Meta.Window -> observed min height
        this._minW = new Map();       // Meta.Window -> observed min width
        this._verifyIds = new Map();  // Map<Meta.Workspace | null, Map<number, sourceId>>
        this._sources = new Set();
        this._saveId = 0;
        this._workareaId = 0;
        this._emptyWsId = 0;
        this._workareaSig = this._getWorkareaSig();
        this._nMonitors = global.display.get_n_monitors();
        this._primaryMonitor = global.display.get_primary_monitor();
        this._swipeHooks = [];
        this._origGetNeighbor = null;
        this._origPrepareSwitch = null;
        this._moving = false;
        this._placing = false;
        this._focus = null;
        this._focusIds = [];

        this._border = new St.Widget({reactive: false, visible: false});
        global.window_group.add_child(this._border);
        this._updateBorderStyle();

        this._settingsId = settings.connect('changed', (s, key) => this._onSetting(key));
        this._mutterWsOnlyPrimaryId = this._mutterSettings.connect(
            'changed::workspaces-only-on-primary', () => this._rebuild());
        this._accentId = St.Settings.get().connect('notify::accent-color',
            () => this._updateBorderStyle());
        this._overviewIds = [
            Main.overview.connect('showing', () => {
                for (const w of [...this._clones.keys()])
                    this._endAnimation(w);
                this._border.hide();
            }),
            Main.overview.connect('hidden', () => this._syncBorder()),
        ];
        const d = global.display;
        this._displayIds = [
            d.connect('notify::focus-window', () => this._updateFocus()),
            d.connect('restacked', () => this._syncBorder()),
            d.connect('workareas-changed', () => {
                this._workareaId = this._clearTimeout(this._workareaId);
                this._workareaId = this._timeout(WORKAREA_DEBOUNCE_MS, () => {
                    this._workareaId = 0;
                    const sig = this._getWorkareaSig();
                    const nMon = global.display.get_n_monitors();
                    const prim = global.display.get_primary_monitor();
                    const topologyChanged = nMon !== this._nMonitors || prim !== this._primaryMonitor;
                    this._nMonitors = nMon;
                    this._primaryMonitor = prim;
                    if (sig !== this._workareaSig || topologyChanged) {
                        this._workareaSig = sig;
                        this._minH.clear();
                        this._minW.clear();
                    }
                    if (topologyChanged)
                        this._rebuild();
                    else
                        this._retileAll(false);
                });
            }),
            d.connect('grab-op-end', (_d, w, op) => this._onGrabOpEnd(w, op)),
            d.connect('window-entered-monitor', (_d, monitor, w) =>
                this._onWindowEnteredMonitor(monitor, w)),
        ];
        this._mapId = global.window_manager.connect('map',
            (_wm, actor) => this._onReady(actor.meta_window));

        for (const k of KEYS) {
            Main.wm.addKeybinding(k, settings, Meta.KeyBindingFlags.NONE,
                Shell.ActionMode.NORMAL, () => this._onKey(k));
        }
        this._setBuiltinOverrides(this._enabled);
        this._hookSwipeGesture(Main.wm._workspaceAnimation?._swipeTracker);
        this._hookSwipeGesture(Main.overview._overview?.controls?._workspacesDisplay?._swipeTracker);
        this._setWorkspaceWrapAround(this._settings.get_boolean('workspace-wrap-around'));

        for (const w of this._allWindows())
            this._track(w);
        this._rebuild();
        this._updateFocus();
    }

    destroy() {
        this._setWorkspaceWrapAround(false);
        this._unhookSwipeGestures();
        this._setBuiltinOverrides(false);
        for (const k of KEYS)
            Main.wm.removeKeybinding(k);
        this._settings.disconnect(this._settingsId);
        this._mutterSettings.disconnect(this._mutterWsOnlyPrimaryId);
        St.Settings.get().disconnect(this._accentId);
        for (const id of this._overviewIds)
            Main.overview.disconnect(id);
        for (const id of this._displayIds)
            global.display.disconnect(id);
        global.window_manager.disconnect(this._mapId);
        for (const [w, ids] of this._winIds)
            ids.forEach(id => w.disconnect(id));
        for (const w of [...this._clones.keys()])
            this._endAnimation(w);
        this._saveId = this._clearTimeout(this._saveId);
        this._workareaId = this._clearTimeout(this._workareaId);
        this._emptyWsId = this._clearTimeout(this._emptyWsId);
        for (const id of this._sources)
            GLib.source_remove(id);
        this._sources.clear();
        this._saveState();
        this._unfocus();
        this._border.destroy();
        this._border = null;
        this._lists.clear();
        this._winIds.clear();
        this._floating.clear();
        this._targets.clear();
        this._origRects.clear();
        this._minH.clear();
        this._minW.clear();
        this._verifyIds.clear();
        this._mutterSettings = null;
        this._settings = null;
    }

    get _enabled() {
        return this._settings.get_boolean('tiling-enabled');
    }

    _workspacesOnlyOnPrimary() {
        return this._mutterSettings?.get_boolean('workspaces-only-on-primary') ?? true;
    }

    _isStickyMonitor(monitor) {
        return this._workspacesOnlyOnPrimary() &&
            monitor !== global.display.get_primary_monitor();
    }

    _bucketWs(ws, monitor) {
        return this._isStickyMonitor(monitor) ? null : ws;
    }

    _isUserSticky(w) {
        if (typeof w.is_always_on_all_workspaces === 'function')
            return w.is_always_on_all_workspaces();
        return w.is_on_all_workspaces() && !this._isStickyMonitor(w.get_monitor());
    }

    _isGrabbing() {
        return global.display.get_grab_op
            ? global.display.get_grab_op() !== Meta.GrabOp.NONE
            : false;
    }

    _allWindows() {
        return global.display.list_all_windows()
            .sort((a, b) => a.get_stable_sequence() - b.get_stable_sequence());
    }

    _timeout(ms, fn) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._sources.delete(id);
            fn();
            return GLib.SOURCE_REMOVE;
        });
        this._sources.add(id);
        return id;
    }

    _clearTimeout(id) {
        if (id && this._sources.delete(id))
            GLib.source_remove(id);
        return 0;
    }

    _cancelVerify(wsKey, monitor) {
        const byMon = this._verifyIds.get(wsKey);
        const id = byMon?.get(monitor);
        if (!id)
            return;
        byMon.delete(monitor);
        if (!byMon.size)
            this._verifyIds.delete(wsKey);
        this._clearTimeout(id);
    }

    _hasVerify(wsKey, monitor) {
        return this._verifyIds.get(wsKey)?.has(monitor) ?? false;
    }

    _setVerify(wsKey, monitor, id) {
        let byMon = this._verifyIds.get(wsKey);
        if (!byMon) {
            byMon = new Map();
            this._verifyIds.set(wsKey, byMon);
        }
        byMon.set(monitor, id);
    }

    _getWorkareaSig() {
        const ws = global.workspace_manager.get_active_workspace();
        if (!ws)
            return '';
        const n = global.display.get_n_monitors();
        const parts = [];
        for (let i = 0; i < n; i++) {
            const a = ws.get_work_area_for_monitor(i);
            parts.push(`${a.x},${a.y},${a.width}x${a.height}`);
        }
        return parts.join(';');
    }

    _workArea(wsKey, monitor) {
        if (monitor < 0 || monitor >= global.display.get_n_monitors())
            return null;
        const ws = wsKey ?? global.workspace_manager.get_active_workspace() ??
            global.workspace_manager.get_workspace_by_index(0);
        return ws ? ws.get_work_area_for_monitor(monitor) : null;
    }

    _monitorAtPoint(x, y) {
        const n = global.display.get_n_monitors();
        for (let i = 0; i < n; i++) {
            const g = global.display.get_monitor_geometry(i);
            if (x >= g.x && x < g.x + g.width && y >= g.y && y < g.y + g.height)
                return i;
        }
        return -1;
    }

    _loadState() {
        const raw = this._settings.get_string('saved-state');
        if (!raw)
            return null;
        let parsed = null;
        try {
            parsed = JSON.parse(raw);
        } catch (e) {
            console.debug(`TileWindows: invalid saved-state JSON: ${e.message}`);
            return null;
        }
        return parsed && typeof parsed === 'object' ? parsed : null;
    }

    _saveState(force = false) {
        this._saveId = this._clearTimeout(this._saveId);
        if (!this._settings || (!this._enabled && !force))
            return;
        const lists = [];
        this._forEachBucket((wsKey, monitor, list) => {
            lists.push([wsKey ? wsKey.index() : -1, monitor, list.map(w => w.get_id())]);
        });
        const state = {
            lists,
            floating: [...this._floating].map(w => w.get_id()),
            minH: [...this._minH].map(([w, h]) => [w.get_id(), h]),
            minW: [...this._minW].map(([w, width]) => [w.get_id(), width]),
        };
        this._settings.set_string('saved-state', JSON.stringify(state));
    }

    _scheduleSave() {
        this._saveId = this._clearTimeout(this._saveId);
        if (!this._settings || !this._enabled)
            return;
        this._saveId = this._timeout(SAVE_DEBOUNCE_MS, () => {
            this._saveId = 0;
            this._saveState();
        });
    }

    // ---------- bucket helpers ----------

    _getList(wsKey, monitor) {
        return this._lists.get(wsKey)?.get(monitor) ?? null;
    }

    _list(wsKey, monitor) {
        let byMon = this._lists.get(wsKey);
        if (!byMon) {
            byMon = new Map();
            this._lists.set(wsKey, byMon);
        }
        let list = byMon.get(monitor);
        if (!list) {
            list = [];
            byMon.set(monitor, list);
        }
        return list;
    }

    _forEachBucket(fn) {
        for (const [wsKey, byMon] of this._lists) {
            for (const [monitor, list] of byMon)
                fn(wsKey, monitor, list);
        }
    }

    _findBucket(w) {
        for (const [wsKey, byMon] of this._lists) {
            for (const [monitor, list] of byMon) {
                if (list.includes(w))
                    return {ws: wsKey, monitor};
            }
        }
        return null;
    }

    _visible(list) {
        return list.filter(w => !w.minimized);
    }

    _removeFromLists(w) {
        this._targets.delete(w);
        for (const [wsKey, byMon] of this._lists) {
            for (const [monitor, list] of byMon) {
                const i = list.indexOf(w);
                if (i < 0)
                    continue;
                list.splice(i, 1);
                if (!list.length) {
                    this._cancelVerify(wsKey, monitor);
                    byMon.delete(monitor);
                    if (!byMon.size)
                        this._lists.delete(wsKey);
                }
                return {ws: wsKey, monitor};
            }
        }
        return null;
    }

    // ---------- window bookkeeping ----------

    _isIgnored(w) {
        if (!w || w.is_override_redirect() || !FLOAT_TYPES.includes(w.get_window_type()))
            return true;
        const wmClass = w.get_wm_class()?.toLowerCase() ?? '';
        const wmInst = w.get_wm_class_instance()?.toLowerCase() ?? '';
        const title = w.get_title()?.toLowerCase() ?? '';
        if (IGNORED_APPS.has(wmClass) || IGNORED_APPS.has(wmInst) || IGNORED_APPS.has(title))
            return true;
        const f = w.get_frame_rect();
        if (f.width <= MIN_WINDOW_DIM && f.height <= MIN_WINDOW_DIM)
            return true;
        return false;
    }

    _onReady(w) {
        if (DEBUG)
            printerr(`[TileWindows:ready] title="${w.get_title()}" wmClass="${w.get_wm_class()}" mon=${w.get_monitor()} type=${w.get_window_type()} or=${w.is_override_redirect()} trans=${!!w.get_transient_for()} skip=${w.is_skip_taskbar()} allws=${w.is_on_all_workspaces()} userSticky=${this._isUserSticky(w)} resize=${w.allows_resize()} max=${w.is_maximized()} rect=${w.get_frame_rect().width}x${w.get_frame_rect().height}`);
        if (this._winIds.has(w) || !w.get_compositor_private() || this._isIgnored(w))
            return;
        this._track(w);
        if (this._enabled) {
            if (this._isTileable(w)) {
                const mon = w.get_monitor();
                const wsKey = this._bucketWs(w.get_workspace(), mon);
                this._insert(w, wsKey, mon, {activate: true});
            } else if (!w.get_transient_for() && !w.is_skip_taskbar()) {
                this._center(w);
            }
        }
        if (global.display.focus_window === w)
            this._updateFocus();
    }

    _track(w) {
        if (this._isIgnored(w))
            return;
        this._winIds.set(w, [
            w.connect('unmanaging', () => this._untrack(w)),
            w.connect('workspace-changed', () => this._onWorkspaceChanged(w)),
            w.connect('notify::minimized', () => this._onMinimized(w)),
            w.connect('notify::fullscreen', () => {
                if (w.is_fullscreen())
                    this._endAnimation(w);
                const b = this._findBucket(w);
                if (b)
                    this._retile(b.ws, b.monitor, !w.is_fullscreen());
                this._syncBorder();
            }),
            w.connect('notify::maximized-horizontally', () => {
                if (!this._placing && !w.is_maximized()) {
                    const b = this._findBucket(w);
                    if (b)
                        this._retile(b.ws, b.monitor);
                }
            }),
            w.connect('notify::maximized-vertically', () => {
                if (!this._placing && !w.is_maximized()) {
                    const b = this._findBucket(w);
                    if (b)
                        this._retile(b.ws, b.monitor);
                }
            }),
            w.connect('size-changed', () => this._onSizeChanged(w)),
        ]);
    }

    _untrack(w) {
        const winWs = w.get_workspace();
        const winMon = w.get_monitor();
        this._winIds.get(w)?.forEach(id => w.disconnect(id));
        this._winIds.delete(w);
        const wasFloating = this._floating.delete(w);
        this._targets.delete(w);
        this._origRects.delete(w);
        this._minH.delete(w);
        this._minW.delete(w);
        this._endAnimation(w);
        if (this._focus === w)
            this._unfocus();
        const old = this._removeFromLists(w);
        if (old)
            this._retile(old.ws, old.monitor);
        if (old || wasFloating)
            this._scheduleSave();
        const closedOnSticky = old ? old.ws === null : this._isStickyMonitor(winMon);
        const closedWs = old ? old.ws : winWs;
        if (!closedOnSticky && closedWs &&
            closedWs === global.workspace_manager.get_active_workspace() &&
            this._settings?.get_boolean('switch-on-empty-workspace'))
            this._scheduleEmptyWorkspaceSwitch(closedWs);
    }

    _hasWindows(ws, exclude = null) {
        const wsOnlyPrimary = this._workspacesOnlyOnPrimary();
        const primary = global.display.get_primary_monitor();
        return ws.list_windows().some(x =>
            x !== exclude && !this._isUserSticky(x) &&
            (!wsOnlyPrimary || x.get_monitor() === primary) &&
            !x.minimized && !this._isIgnored(x) && this._winIds.has(x));
    }

    _getMainWindow(ws) {
        const primary = global.display.get_primary_monitor();
        if (this._enabled) {
            const primaryTiled = this._visible(this._getList(ws, primary) ?? []);
            if (primaryTiled.length > 0)
                return primaryTiled[0];
            const byMon = this._lists.get(ws);
            if (byMon) {
                for (const list of byMon.values()) {
                    const vis = this._visible(list);
                    if (vis.length > 0)
                        return vis[0];
                }
            }
        }
        const wsOnlyPrimary = this._workspacesOnlyOnPrimary();
        const candidates = ws.list_windows().filter(x =>
            !this._isUserSticky(x) &&
            (!wsOnlyPrimary || x.get_monitor() === primary) &&
            !x.minimized && !this._isIgnored(x) && this._winIds.has(x));
        if (candidates.length === 0)
            return null;
        if (candidates.length === 1)
            return candidates[0];
        return candidates.reduce((best, w) => {
            const br = best.get_frame_rect();
            const wr = w.get_frame_rect();
            return (wr.x < br.x || (wr.x === br.x && wr.y < br.y)) ? w : best;
        });
    }

    _scheduleEmptyWorkspaceSwitch(ws) {
        this._emptyWsId = this._clearTimeout(this._emptyWsId);
        this._emptyWsId = this._timeout(EMPTY_WS_DELAY_MS, () => {
            this._emptyWsId = 0;
            if (!this._settings?.get_boolean('switch-on-empty-workspace') || Main.overview.visible)
                return;
            const wm = global.workspace_manager;
            const active = wm.get_active_workspace();
            if (!active || active !== ws || this._hasWindows(active))
                return;
            const idx = active.index();
            const n = wm.get_n_workspaces();
            let target = null;
            for (let i = idx - 1; i >= 0; i--) {
                const cand = wm.get_workspace_by_index(i);
                if (cand && this._hasWindows(cand)) {
                    target = cand;
                    break;
                }
            }
            if (!target) {
                for (let i = idx + 1; i < n; i++) {
                    const cand = wm.get_workspace_by_index(i);
                    if (cand && this._hasWindows(cand)) {
                        target = cand;
                        break;
                    }
                }
            }
            if (target) {
                const now = global.get_current_time();
                const mainWin = this._getMainWindow(target);
                if (mainWin)
                    target.activate_with_focus(mainWin, now);
                else
                    target.activate(now);
            }
        });
    }

    _isTileable(w) {
        return w.get_window_type() === Meta.WindowType.NORMAL &&
            !w.is_override_redirect() &&
            !w.get_transient_for() &&
            !w.is_skip_taskbar() &&
            !this._isUserSticky(w) &&
            (w.allows_resize() || w.is_maximized()) &&
            !this._floating.has(w);
    }

    // moved = true: window arrived from another workspace or monitor -> becomes main
    // when the destination is full, and the last tile overflows.
    // Otherwise a full bucket sends w itself away.
    _insert(w, wsKey, monitor, {activate = false, moved = false} = {}) {
        if (monitor < 0 || monitor >= global.display.get_n_monitors())
            return;
        if (!this._isStickyMonitor(monitor) && !wsKey)
            return;
        const list = this._list(wsKey, monitor);
        if (list.includes(w))
            return;
        if (!this._origRects.has(w) && !w.is_maximized() && !w.is_fullscreen()) {
            const f = w.get_frame_rect();
            if (f.width > MIN_WINDOW_DIM && f.height > MIN_WINDOW_DIM)
                this._origRects.set(w, {width: f.width, height: f.height});
        }
        if (w.is_maximized())
            w.unmaximize();
        if (this._visible(list).length < MAX_TILES) {
            list.push(w);
            this._retile(wsKey, monitor);
        } else if (moved) {
            list.unshift(w);
            const last = this._visible(list).pop();
            this._overflow(last, monitor, false);
            this._retile(wsKey, monitor);
        } else {
            this._overflow(w, monitor, activate);
        }
    }

    _emptyWorkspace(exclude, monitor) {
        const wm = global.workspace_manager;
        const last = wm.get_workspace_by_index(wm.get_n_workspaces() - 1);
        const hasOwnTiled = (this._getList(last, monitor)?.length ?? 0) > 0;
        const hasOtherOnMon = last.list_windows().some(x =>
            !this._isUserSticky(x) && x.get_monitor() === monitor);
        const empty = last !== exclude && !hasOwnTiled && !hasOtherOnMon;
        return empty ? last : wm.append_new_workspace(false, global.get_current_time());
    }

    _overflow(w, fromMonitor, activate, target = null) {
        const isSticky = this._isStickyMonitor(fromMonitor);
        const primary = global.display.get_primary_monitor();
        let targetMon = fromMonitor;
        let targetWs = target;

        if (isSticky) {
            targetMon = primary;
            if (!targetWs) {
                const active = global.workspace_manager.get_active_workspace();
                if (active && this._visible(this._getList(active, primary) ?? []).length < MAX_TILES)
                    targetWs = active;
                else
                    targetWs = this._emptyWorkspace(active, primary);
            }
        } else {
            const fromWs = w.get_workspace();
            targetWs ??= this._emptyWorkspace(fromWs, fromMonitor);
        }

        this._removeFromLists(w);
        this._moving = true;
        try {
            if (w.get_monitor() !== targetMon)
                w.move_to_monitor(targetMon);
            if (w.get_workspace() !== targetWs)
                w.change_workspace(targetWs);
        } finally {
            this._moving = false;
        }
        this._list(targetWs, targetMon).push(w);
        this._retile(targetWs, targetMon);
        if (activate)
            targetWs.activate_with_focus(w, global.get_current_time());
        return targetWs;
    }

    _onWorkspaceChanged(w) {
        if (this._moving || !this._enabled)
            return;
        const mon = w.get_monitor();
        if (this._isStickyMonitor(mon))
            return;
        const ws = w.get_workspace();
        if (this._getList(ws, mon)?.includes(w))
            return;
        const old = this._removeFromLists(w);
        if (old)
            this._retile(old.ws, old.monitor);
        if (this._isTileable(w))
            this._insert(w, ws, mon, {moved: true});
        this._scheduleSave();
    }

    _onWindowEnteredMonitor(monitor, w) {
        if (this._moving || this._placing || !this._enabled || !w || !this._winIds.has(w))
            return;
        if (this._isGrabbing())
            return;
        if (monitor < 0 || monitor >= global.display.get_n_monitors())
            return;
        const old = this._findBucket(w);
        if (old && old.monitor === monitor)
            return;
        if (!this._isTileable(w))
            return;
        this._removeFromLists(w);
        if (old && old.monitor < global.display.get_n_monitors())
            this._retile(old.ws, old.monitor);
        const wsKey = this._bucketWs(
            w.get_workspace() ?? global.workspace_manager.get_active_workspace(),
            monitor);
        this._insert(w, wsKey, monitor, {moved: true});
        this._scheduleSave();
    }

    _onMinimized(w) {
        if (w.minimized)
            this._endAnimation(w);
        const b = this._findBucket(w);
        if (!b)
            return;
        const list = this._getList(b.ws, b.monitor);
        if (!list?.includes(w))
            return;
        if (!w.minimized && this._visible(list).length > MAX_TILES)
            this._overflow(w, b.monitor, true);
        this._retile(b.ws, b.monitor);
        this._scheduleSave();
    }

    _rebuild() {
        for (const byMon of this._verifyIds.values()) {
            for (const id of byMon.values())
                this._clearTimeout(id);
        }
        this._verifyIds.clear();
        this._lists.clear();
        if (!this._enabled)
            return;
        const saved = this._loadState();
        const tracked = this._allWindows().filter(w => this._winIds.has(w));
        const byId = new Map(tracked.map(w => [w.get_id(), w]));
        const primary = global.display.get_primary_monitor();

        if (Array.isArray(saved?.floating)) {
            for (const id of saved.floating) {
                const w = byId.get(id);
                if (w)
                    this._floating.add(w);
            }
        }
        if (Array.isArray(saved?.minH)) {
            for (const entry of saved.minH) {
                if (!Array.isArray(entry) || entry.length < 2)
                    continue;
                const [id, h] = entry;
                const w = byId.get(id);
                if (w && typeof h === 'number' && Number.isFinite(h) && h > 0)
                    this._minH.set(w, h);
            }
        }
        if (Array.isArray(saved?.minW)) {
            for (const entry of saved.minW) {
                if (!Array.isArray(entry) || entry.length < 2)
                    continue;
                const [id, width] = entry;
                const w = byId.get(id);
                if (w && typeof width === 'number' && Number.isFinite(width) && width > 0)
                    this._minW.set(w, width);
            }
        }

        // Key: `${wsIdx}:${monitor}`
        const savedLists = new Map();
        if (Array.isArray(saved?.lists)) {
            for (const entry of saved.lists) {
                if (!Array.isArray(entry))
                    continue;
                if (entry.length >= 3 && Array.isArray(entry[2]))
                    savedLists.set(`${entry[0]}:${entry[1]}`, entry[2]);
                else if (entry.length === 2 && Array.isArray(entry[1]))
                    savedLists.set(`${entry[0]}:${primary}`, entry[1]);
            }
        }

        // Group tileable windows by bucket (wsKey, monitor)
        const buckets = new Map(); // wsKey -> Map<monitor, Meta.Window[]>
        for (const w of tracked) {
            if (!this._isTileable(w))
                continue;
            const mon = w.get_monitor();
            if (mon < 0 || mon >= global.display.get_n_monitors())
                continue;
            const wsKey = this._bucketWs(w.get_workspace(), mon);
            if (!this._isStickyMonitor(mon) && !wsKey)
                continue;
            let byMon = buckets.get(wsKey);
            if (!byMon) {
                byMon = new Map();
                buckets.set(wsKey, byMon);
            }
            let arr = byMon.get(mon);
            if (!arr) {
                arr = [];
                byMon.set(mon, arr);
            }
            arr.push(w);
        }

        const entries = [];
        for (const [wsKey, byMon] of buckets) {
            for (const [mon, windows] of byMon)
                entries.push([wsKey, mon, windows]);
        }
        entries.sort(([wsA, mA], [wsB, mB]) => {
            const idxA = wsA ? wsA.index() : -1;
            const idxB = wsB ? wsB.index() : -1;
            return idxA !== idxB ? idxA - idxB : mA - mB;
        });

        const spills = new Map(); // targetMonitor -> Meta.Workspace
        for (const [wsKey, mon, windows] of entries) {
            const wsIdx = wsKey ? wsKey.index() : -1;
            const winSet = new Set(windows);
            const ordered = [];
            const seen = new Set();
            for (const id of savedLists.get(`${wsIdx}:${mon}`) ?? []) {
                const w = byId.get(id);
                if (w && winSet.has(w) && !seen.has(w)) {
                    ordered.push(w);
                    seen.add(w);
                }
            }
            for (const w of windows) {
                if (!seen.has(w))
                    ordered.push(w);
            }
            for (const w of ordered) {
                const list = this._list(wsKey, mon);
                if (this._visible(list).length < MAX_TILES || w.minimized) {
                    list.push(w);
                    continue;
                }
                const spillMon = this._isStickyMonitor(mon) ? primary : mon;
                let spill = spills.get(spillMon) ?? null;
                if (spill && this._visible(this._getList(spill, spillMon) ?? []).length >= MAX_TILES)
                    spill = null;
                spill = this._overflow(w, mon, false, spill);
                spills.set(spillMon, spill);
            }
        }
        this._retileAll(false);
    }

    // ---------- layout ----------

    _retileAll(animate = true) {
        this._forEachBucket((wsKey, monitor) => this._retile(wsKey, monitor, animate));
    }

    _computeLayout(wsKey, monitor, list) {
        const area = this._workArea(wsKey, monitor);
        if (!area)
            return null;
        const g = this._settings.get_int('gap');
        const equalSplit = this._settings.get_boolean('equal-split');
        const minH = list.length === 3
            ? [this._minH.get(list[1]) ?? 0, this._minH.get(list[2]) ?? 0]
            : null;
        const minW = list.length >= 2
            ? [this._minW.get(list[0]) ?? 0, Math.max(...list.slice(1).map(w => this._minW.get(w) ?? 0))]
            : null;
        return {
            rects: layout(area, list.length, g, minH, equalSplit, minW),
            availW: area.width - 3 * g,
            availStackH: area.height - 3 * g,
        };
    }

    _retile(wsKey, monitor, animate = true) {
        if (!this._enabled || monitor < 0 || monitor >= global.display.get_n_monitors())
            return;
        if (!this._isStickyMonitor(monitor) && !wsKey)
            return;
        this._cancelVerify(wsKey, monitor);
        const list = this._visible(this._getList(wsKey, monitor) ?? [])
            .filter(w => !w.is_fullscreen());
        if (!list.length)
            return;
        const computed = this._computeLayout(wsKey, monitor, list);
        if (!computed)
            return;
        const {rects, availW, availStackH} = computed;
        list.forEach((w, i) => {
            this._targets.set(w, rects[i]);
            this._place(w, rects[i], animate);
        });
        this._verify(wsKey, monitor, list, rects, availW, availStackH, VERIFY_TRIES);
        this._scheduleSave();
        this._debugDump('retile');
    }

    _onSizeChanged(w) {
        if (this._placing || !this._enabled || this._floating.has(w) ||
            w.minimized || w.is_fullscreen() || w.is_maximized() || this._isGrabbing())
            return;
        const b = this._findBucket(w);
        if (!b || this._hasVerify(b.ws, b.monitor))
            return;
        const target = this._targets.get(w);
        if (!target)
            return;
        if (sameRect(w.get_frame_rect(), target))
            return;
        const list = this._visible(this._getList(b.ws, b.monitor) ?? []).filter(x => !x.is_fullscreen());
        if (!list.includes(w))
            return;
        const computed = this._computeLayout(b.ws, b.monitor, list);
        if (!computed)
            return;
        const {rects, availW, availStackH} = computed;
        const idx = list.indexOf(w);
        this._place(w, rects[idx], false);
        this._verify(b.ws, b.monitor, list, rects, availW, availStackH, 2);
    }

    // Clients may ignore the first configure (e.g. while mapping) or resize
    // themselves later: re-apply until it sticks, adapt column split or right-stack
    // split if a window has a larger min-width/min-height, or float windows that cannot fit.
    _verify(wsKey, monitor, list, rects, availW, availStackH, tries) {
        this._cancelVerify(wsKey, monitor);
        const id = this._timeout(MINSIZE_CHECK_MS, () => {
            const byMon = this._verifyIds.get(wsKey);
            byMon?.delete(monitor);
            if (byMon && !byMon.size)
                this._verifyIds.delete(wsKey);
            const bad = list.filter((w, i) => this._winIds.has(w) &&
                this._getList(wsKey, monitor)?.includes(w) && !w.minimized &&
                !w.is_fullscreen() && !sameRect(w.get_frame_rect(), rects[i]));
            if (!bad.length)
                return;
            if (tries > 1) {
                bad.forEach(w => this._place(w, rects[list.indexOf(w)], false));
                this._verify(wsKey, monitor, list, rects, availW, availStackH, tries - 1);
                return;
            }
            let changed = false;
            for (const w of bad) {
                const i = list.indexOf(w);
                const f = w.get_frame_rect(), r = rects[i];
                if (list.length >= 2 && f.width > r.width + 2 && !this._minW.has(w)) {
                    const otherMinW = i === 0
                        ? Math.max(...list.slice(1).map(o => this._minW.get(o) ?? 0))
                        : (this._minW.get(list[0]) ?? 0);
                    if (availW - f.width >= Math.max(MIN_COL_WIDTH, otherMinW)) {
                        this._minW.set(w, f.width);
                        changed = true;
                        break;
                    }
                }
                const other = list[i === 1 ? 2 : 1];
                if (list.length === 3 && i >= 1 && f.width <= r.width + 2 &&
                    !this._minH.has(w) && !this._minH.has(other) &&
                    availStackH - f.height >= MIN_STACK_HEIGHT) {
                    this._minH.set(w, f.height);
                    changed = true;
                    break;
                }
                if (f.width > r.width + 2 || f.height > r.height + 2) {
                    this._floating.add(w);
                    this._minH.delete(w);
                    this._minW.delete(w);
                    this._removeFromLists(w);
                    this._restoreAndCenter(w);
                    changed = true;
                }
            }
            if (changed) {
                this._retile(wsKey, monitor, false);
                this._scheduleSave();
            }
        });
        this._setVerify(wsKey, monitor, id);
    }

    _place(w, r, animate) {
        const wasMaximized = w.is_maximized();
        if (wasMaximized)
            w.unmaximize();
        const old = w.get_frame_rect();
        if (!wasMaximized && sameRect(old, r)) {
            if (!animate)
                this._endAnimation(w);
            return;
        }
        const actor = w.get_compositor_private();
        const dur = this._settings.get_int('animation-duration');
        const onActiveWs = this._isStickyMonitor(w.get_monitor()) ||
            w.get_workspace() === global.workspace_manager.get_active_workspace();
        if (!wasMaximized && animate && dur > 0 && actor?.visible && !Main.overview.visible &&
            onActiveWs && old.width > 0 && old.height > 0)
            this._animate(w, actor, old, r, dur);
        else
            this._endAnimation(w);
        this._placing = true;
        try {
            w.move_resize_frame(true, r.x, r.y, r.width, r.height);
        } finally {
            this._placing = false;
        }
    }

    // A clone of the old buffer is stretched to the new geometry while
    // the real actor stays hidden and resizes underneath.
    _animate(w, actor, old, r, dur) {
        this._endAnimation(w);
        const dx = actor.x - old.x, dy = actor.y - old.y;
        const dw = actor.width - old.width, dh = actor.height - old.height;
        const clone = new Clutter.Clone({
            source: actor, x: actor.x, y: actor.y,
            width: actor.width, height: actor.height,
        });
        global.window_group.insert_child_above(clone, actor);
        actor.opacity = 0;
        this._clones.set(w, clone);
        if (this._focus === w)
            this._border.hide();
        clone.ease({
            x: r.x + dx, y: r.y + dy,
            width: r.width + dw, height: r.height + dh,
            duration: dur,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: () => this._endAnimation(w),
        });
    }

    _endAnimation(w) {
        const clone = this._clones.get(w);
        if (!clone)
            return;
        this._clones.delete(w);
        const actor = w.get_compositor_private();
        if (actor)
            actor.opacity = 255;
        clone.destroy();
        if (this._focus === w)
            this._syncBorder();
    }

    _center(w) {
        const a = w.get_work_area_current_monitor();
        const f = w.get_frame_rect();
        w.move_frame(true, a.x + Math.round((a.width - f.width) / 2),
            a.y + Math.round((a.height - f.height) / 2));
    }

    _restoreAndCenter(w) {
        const orig = this._origRects.get(w);
        const a = w.get_work_area_current_monitor();
        const f = w.get_frame_rect();
        const width = orig ? Math.min(orig.width, a.width) : f.width;
        const height = orig ? Math.min(orig.height, a.height) : f.height;
        const x = a.x + Math.round((a.width - width) / 2);
        const y = a.y + Math.round((a.height - height) / 2);
        this._placing = true;
        try {
            if (orig)
                w.move_resize_frame(true, x, y, width, height);
            else
                w.move_frame(true, x, y);
        } finally {
            this._placing = false;
        }
    }

    // ---------- focus border ----------

    _updateBorderStyle() {
        const b = this._settings.get_int('border-width');
        const r = this._settings.get_int('border-radius');
        const outerRadius = r > 0 ? b + r : 0;
        const color = this._settings.get_boolean('use-accent-color')
            ? '-st-accent-color' : this._settings.get_string('border-color');
        this._border.set_style(
            `background-color: transparent; border: ${b}px solid ${color}; border-radius: ${outerRadius}px;`
        );
        this._syncBorder();
    }

    _unfocus() {
        if (this._focus)
            this._focusIds.forEach(id => this._focus.disconnect(id));
        this._focus = null;
        this._focusIds = [];
        this._border?.hide();
    }

    _updateFocus() {
        const w = global.display.focus_window;
        if (w && this._isIgnored(w) && this._focus &&
            this._winIds.has(this._focus) && !this._focus.minimized)
            return;
        this._unfocus();
        if (!w || !this._winIds.has(w))
            return;
        this._focus = w;
        this._focusIds = [
            w.connect('position-changed', () => this._syncBorder()),
            w.connect('size-changed', () => this._syncBorder()),
        ];
        this._syncBorder();
    }

    _syncBorder() {
        const w = this._focus;
        const b = this._settings?.get_int('border-width') ?? 0;
        const actor = w?.get_compositor_private();
        if (!actor || !actor.visible || actor.get_parent() !== global.window_group ||
            b === 0 || w.minimized || w.is_fullscreen() ||
            this._clones.has(w) || Main.overview.visible) {
            if (DEBUG)
                printerr(`[TileWindows:border-hide] focus=${w?.get_title()} actor=${!!actor} b=${b} clone=${this._clones.has(w)} ov=${Main.overview.visible}`);
            this._border?.hide();
            return;
        }
        const f = w.get_frame_rect();
        if (f.width <= 0 || f.height <= 0) {
            this._border?.hide();
            return;
        }
        const sf = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const bp = b * sf;
        this._border.set_position(f.x - bp, f.y - bp);
        this._border.set_size(f.width + 2 * bp, f.height + 2 * bp);
        global.window_group.set_child_above_sibling(this._border, actor);
        this._border.show();
        if (DEBUG)
            printerr(`[TileWindows:border-show] focus=${w.get_title()} pos=${f.x - bp},${f.y - bp} size=${f.width + 2 * bp}x${f.height + 2 * bp}`);
    }

    // ---------- settings & keys ----------

    _onSetting(key) {
        if (key === 'tiling-enabled') {
            if (!this._enabled && this._saveId)
                this._saveState(true);
            this._setBuiltinOverrides(this._enabled);
            this._rebuild();
        } else if (key === 'gap' || key === 'equal-split') {
            this._minH.clear();
            this._minW.clear();
            this._retileAll();
        } else if (key === 'border-width' || key === 'border-radius' ||
                   key === 'border-color' || key === 'use-accent-color')
            this._updateBorderStyle();
        else if (key === 'workspace-wrap-around')
            this._setWorkspaceWrapAround(this._settings.get_boolean('workspace-wrap-around'));
    }

    _setBuiltinOverrides(enable) {
        for (const [name, dir] of BUILTIN_MOVES) {
            Meta.keybindings_set_custom_handler(name, enable
                ? (_d, window) => {
                    const w = window ?? global.display.focus_window;
                    if (w && this._enabled)
                        this._swapDirection(w, dir);
                }
                : null);
        }
    }

    _hookSwipeGesture(tracker) {
        const gesture = tracker?._touchpadGesture;
        if (!gesture || this._swipeHooks.some(([g]) => g === gesture))
            return;
        const origEmit = gesture.emit;
        const tiler = this;
        gesture.emit = function (signal, ...args) {
            if (signal === 'update' && args.length >= 2 &&
                tiler._settings?.get_boolean('invert-workspace-swipe'))
                args[1] = -args[1];
            return origEmit.call(this, signal, ...args);
        };
        this._swipeHooks.push([gesture, origEmit]);
    }

    _unhookSwipeGestures() {
        for (let i = this._swipeHooks.length - 1; i >= 0; i--) {
            const [gesture, origEmit] = this._swipeHooks[i];
            gesture.emit = origEmit;
        }
        this._swipeHooks = [];
    }

    _setWorkspaceWrapAround(enable) {
        if (enable) {
            if (!this._origGetNeighbor) {
                const orig = Meta.Workspace.prototype.get_neighbor;
                this._origGetNeighbor = orig;
                Meta.Workspace.prototype.get_neighbor = function (dir) {
                    const wm = global.workspace_manager;
                    const n = wm.n_workspaces;
                    if (n <= 1)
                        return orig.call(this, dir);
                    const idx = this.index();
                    if (dir === Meta.MotionDirection.UP || dir === Meta.MotionDirection.LEFT)
                        return wm.get_workspace_by_index(idx > 0 ? idx - 1 : n - 1);
                    if (dir === Meta.MotionDirection.DOWN || dir === Meta.MotionDirection.RIGHT)
                        return wm.get_workspace_by_index(idx < n - 1 ? idx + 1 : 0);
                    return orig.call(this, dir);
                };
            }
            const anim = Main.wm._workspaceAnimation;
            if (anim && !this._origPrepareSwitch) {
                const origPrepare = anim._prepareWorkspaceSwitch;
                this._origPrepareSwitch = origPrepare;
                anim._prepareWorkspaceSwitch = function (workspaceIndices) {
                    let wrappedTwo = false;
                    if (!workspaceIndices) {
                        const wm = global.workspace_manager;
                        const n = wm.get_n_workspaces();
                        if (n >= 2) {
                            const active = wm.get_active_workspace_index();
                            if (active === 0) {
                                workspaceIndices = [n - 1, 0, 1];
                                wrappedTwo = n === 2;
                            } else if (active === n - 1) {
                                workspaceIndices = [n - 2, n - 1, 0];
                                wrappedTwo = n === 2;
                            }
                        }
                    }
                    origPrepare.call(this, workspaceIndices);
                    if (wrappedTwo && this._switchData?.monitors) {
                        for (const group of this._switchData.monitors) {
                            group.getWorkspaceProgress = function (ws) {
                                const cur = this.progress;
                                let best = 0;
                                let bestDist = Infinity;
                                for (const g of this._workspaceGroups) {
                                    if (g.workspace.index() === ws.index()) {
                                        const p = this._getWorkspaceGroupProgress(g);
                                        const d = Math.abs(p - cur);
                                        if (d < bestDist) {
                                            bestDist = d;
                                            best = p;
                                        }
                                    }
                                }
                                return best;
                            };
                        }
                    }
                };
            }
        } else {
            if (this._origGetNeighbor) {
                Meta.Workspace.prototype.get_neighbor = this._origGetNeighbor;
                this._origGetNeighbor = null;
            }
            const anim = Main.wm._workspaceAnimation;
            if (anim && this._origPrepareSwitch) {
                anim._prepareWorkspaceSwitch = this._origPrepareSwitch;
                this._origPrepareSwitch = null;
            }
        }
    }

    _onKey(key) {
        if (key === 'toggle-tiling') {
            this._settings.set_boolean('tiling-enabled', !this._enabled);
            return;
        }
        const w = global.display.focus_window;
        if (!w || !this._enabled)
            return;
        if (key === 'swap-main')
            this._swapMain(w);
        else if (key === 'toggle-float')
            this._toggleFloat(w);
        else if (key === 'move-to-monitor')
            this._moveToNextMonitor(w);
        else
            this._focusDirection(w, key.slice(6));
    }

    _moveToNextMonitor(w) {
        const n = global.display.get_n_monitors();
        if (n < 2)
            return;
        const curMon = w.get_monitor();
        const targetMon = (curMon + 1) % n;
        this._moveWindowToMonitor(w, targetMon);
    }

    _moveWindowToMonitor(w, targetMon) {
        if (targetMon < 0 || targetMon >= global.display.get_n_monitors())
            return;
        if (!this._isTileable(w)) {
            this._moving = true;
            try {
                w.move_to_monitor(targetMon);
            } finally {
                this._moving = false;
            }
            return;
        }
        const old = this._removeFromLists(w);
        if (old)
            this._retile(old.ws, old.monitor);
        const activeWs = global.workspace_manager.get_active_workspace();
        this._moving = true;
        try {
            if (w.get_monitor() !== targetMon)
                w.move_to_monitor(targetMon);
            if (!this._isStickyMonitor(targetMon) && activeWs && w.get_workspace() !== activeWs)
                w.change_workspace(activeWs);
        } finally {
            this._moving = false;
        }
        const wsKey = this._bucketWs(w.get_workspace() ?? activeWs, targetMon);
        this._insert(w, wsKey, targetMon, {activate: true, moved: true});
        w.activate(global.get_current_time());
        this._scheduleSave();
    }

    _swapMain(w) {
        const b = this._findBucket(w);
        if (!b)
            return;
        const list = this._getList(b.ws, b.monitor);
        const i = list?.indexOf(w) ?? -1;
        if (i < 0)
            return;
        let j = 0;
        if (i === 0) {
            const ws = b.ws ?? global.workspace_manager.get_active_workspace();
            const other = global.display.get_tab_list(Meta.TabList.NORMAL, ws)
                .find(x => x !== w && list.includes(x) && !x.minimized);
            if (!other)
                return;
            j = list.indexOf(other);
        }
        [list[i], list[j]] = [list[j], list[i]];
        this._retile(b.ws, b.monitor);
        this._scheduleSave();
    }

    _toggleFloat(w) {
        if (this._floating.delete(w)) {
            if (this._isTileable(w)) {
                const mon = w.get_monitor();
                const wsKey = this._bucketWs(w.get_workspace(), mon);
                this._insert(w, wsKey, mon, {activate: true});
            }
            this._scheduleSave();
            return;
        }
        if (!this._isTileable(w))
            return;
        this._floating.add(w);
        const old = this._removeFromLists(w);
        this._restoreAndCenter(w);
        if (old)
            this._retile(old.ws, old.monitor);
        this._scheduleSave();
    }

    _neighbor(w, dir, sameMonitor = false) {
        const f = w.get_frame_rect();
        const cx = f.x + f.width / 2, cy = f.y + f.height / 2;
        const activeWs = global.workspace_manager.get_active_workspace();
        const wMon = w.get_monitor();
        let best = null, bestScore = Infinity;
        for (const o of global.display.list_all_windows()) {
            if (o === w || o.minimized || !this._winIds.has(o))
                continue;
            const oMon = o.get_monitor();
            if (sameMonitor && oMon !== wMon)
                continue;
            if (!this._isStickyMonitor(oMon) && o.get_workspace() !== activeWs)
                continue;
            const r = o.get_frame_rect();
            const dx = r.x + r.width / 2 - cx, dy = r.y + r.height / 2 - cy;
            const [main, side] = dir === 'left' ? [-dx, dy] : dir === 'right' ? [dx, dy]
                : dir === 'up' ? [-dy, dx] : [dy, dx];
            if (main <= 0)
                continue;
            const score = main + 2 * Math.abs(side);
            if (score < bestScore) {
                best = o;
                bestScore = score;
            }
        }
        return best;
    }

    _focusDirection(w, dir) {
        this._neighbor(w, dir, false)?.activate(global.get_current_time());
    }

    _swapDirection(w, dir) {
        const b = this._findBucket(w);
        if (!b)
            return;
        const list = this._getList(b.ws, b.monitor);
        const i = list?.indexOf(w) ?? -1;
        if (i < 0)
            return;
        const other = this._neighbor(w, dir, true);
        const j = other ? list.indexOf(other) : -1;
        if (j < 0)
            return;
        [list[i], list[j]] = [list[j], list[i]];
        this._retile(b.ws, b.monitor);
        this._scheduleSave();
    }

    _onGrabOpEnd(w, op) {
        if (!w || !this._enabled)
            return;
        const isMove = op === Meta.GrabOp.MOVING ||
            op === Meta.GrabOp.MOVING_UNCONSTRAINED ||
            op === Meta.GrabOp.KEYBOARD_MOVING;
        const old = this._findBucket(w);
        if (!old)
            return;

        if (isMove) {
            const [px, py] = global.get_pointer();
            const ptrMon = op !== Meta.GrabOp.KEYBOARD_MOVING ? this._monitorAtPoint(px, py) : -1;
            const targetMon = ptrMon >= 0 ? ptrMon : w.get_monitor();
            if (targetMon >= 0 && targetMon !== old.monitor) {
                this._moveWindowToMonitor(w, targetMon);
                return;
            }
            const list = this._getList(old.ws, old.monitor);
            const i = list?.indexOf(w) ?? -1;
            if (i < 0)
                return;
            const f = w.get_frame_rect();
            const cx = f.x + f.width / 2, cy = f.y + f.height / 2;
            const contains = (r, x, y) =>
                x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;
            const candidates = list.filter(o => o !== w && !o.minimized && !o.is_fullscreen());
            const target = (op !== Meta.GrabOp.KEYBOARD_MOVING
                ? candidates.find(o => contains(this._targets.get(o) ?? o.get_frame_rect(), px, py))
                : null) ??
                candidates.find(o => contains(this._targets.get(o) ?? o.get_frame_rect(), cx, cy));
            if (target) {
                const j = list.indexOf(target);
                [list[i], list[j]] = [list[j], list[i]];
                this._scheduleSave();
            }
        }
        this._retile(old.ws, old.monitor);
    }

    _debugDump(tag) {
        if (!DEBUG)
            return;
        const rows = [];
        this._forEachBucket((wsKey, monitor, list) => {
            const wsTag = wsKey ? `ws${wsKey.index()}` : 'sticky';
            for (const w of list) {
                const f = w.get_frame_rect();
                rows.push(`${wsTag}@m${monitor}:"${w.get_title()}"(${f.x},${f.y},${f.width}x${f.height},max=${w.is_maximized()})`);
            }
        });
        const b = this._border;
        printerr(`[TileWindows:${tag}] ${rows.join(' | ')} || border(vis=${b?.visible},pos=${b?.x},${b?.y},size=${b?.width}x${b?.height})`);
    }
}
