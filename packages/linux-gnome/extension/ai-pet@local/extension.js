import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';

import {MAX_PET_SIZE, MIN_PET_SIZE, PET_SIZE_STEP, PetActor} from './petActor.js';
import {QuotaStore, readJson} from './quotaStore.js';
import {QuotaDetails, summary} from './quotaView.js';

export default class AiPetExtension extends Extension {
    enable() {
        this._refreshProcess = null;
        this._refreshCancel = null;
        const sizeRange = MAX_PET_SIZE - MIN_PET_SIZE;
        const sizeLabel = new St.Label({y_align: Clutter.ActorAlign.CENTER});
        const sizeSlider = new Slider(0);
        sizeSlider.accessible_name = 'Pet Size';
        const syncSize = size => {
            sizeLabel.text = `Pet Size · ${size}px`;
            sizeSlider.value = (size - MIN_PET_SIZE) / sizeRange;
        };
        this._pet = new PetActor(this.dir, syncSize);
        syncSize(this._pet.size);
        this._indicator = new PanelMenu.Button(0.5, 'AI Pet quota');
        this._summary = new St.Label({
            text: 'GPT —  ·  Gemini —',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'ai-pet-panel-label',
        });
        this._indicator.add_child(this._summary);

        const menu = this._indicator.menu;
        this._details = new QuotaDetails((id, eventId) => {
            try {
                this._store.confirmReset(id, eventId);
                menu.close();
            } catch (error) {
                Main.notifyError('无法确认额度重置', error.message);
            }
        });
        const detailsItem = new PopupMenu.PopupBaseMenuItem({
            style_class: 'ai-pet-menu-details',
            reactive: false,
            can_focus: false,
        });
        detailsItem.add_child(this._details.actor);
        menu.addMenuItem(detailsItem);
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        const visibility = menu.addAction('Hide Pet', () => {
            const visible = !this._pet.actor.visible;
            this._pet.setVisible(visible);
            visibility.label.set_text(visible ? 'Hide Pet' : 'Show Pet');
            playSkit.setSensitive(visible);
        });
        const wanderMode = new PopupMenu.PopupSwitchMenuItem('Wander Mode', this._pet.wanderMode);
        wanderMode.connect('toggled', (_item, enabled) => this._pet.setWanderMode(enabled));
        menu.addMenuItem(wanderMode);
        const sizeItem = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        sizeItem.add_child(sizeLabel);
        sizeItem.add_child(sizeSlider);
        menu.addMenuItem(sizeItem);
        sizeSlider.connectObject(
            'notify::value', () => {
                const steps = Math.round(sizeSlider.value * sizeRange / PET_SIZE_STEP);
                this._pet.setSize(MIN_PET_SIZE + steps * PET_SIZE_STEP);
            },
            'key-press-event', (_slider, event) => {
                const key = event.get_key_symbol();
                if (key !== Clutter.KEY_Left && key !== Clutter.KEY_Right)
                    return Clutter.EVENT_PROPAGATE;
                const rtl = sizeSlider.get_text_direction() === Clutter.TextDirection.RTL;
                const increase = key === (rtl ? Clutter.KEY_Left : Clutter.KEY_Right);
                const size = this._pet.size + (increase ? PET_SIZE_STEP : -PET_SIZE_STEP);
                sizeSlider.value = (size - MIN_PET_SIZE) / sizeRange;
                return Clutter.EVENT_STOP;
            }, this._indicator);
        this._refreshItem = menu.addAction('Refresh Now', () => this._refresh());
        const autoSkit = new PopupMenu.PopupSwitchMenuItem('Auto Skit', this._pet.autoSkit);
        autoSkit.connect('toggled', (_item, enabled) => this._pet.setAutoSkit(enabled));
        menu.addMenuItem(autoSkit);
        const quietSkit = new PopupMenu.PopupSwitchMenuItem('Quiet Skit', this._pet.quietSkit);
        quietSkit.connect('toggled', (_item, enabled) => this._pet.setQuietSkit(enabled));
        menu.addMenuItem(quietSkit);
        const playSkit = menu.addAction('Play Skit', () => this._pet.playSkit());
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        let onChange = providers => {
            this._summary.set_text(summary(providers));
            this._details.render(providers);
            this._pet.renderState(providers);
        };

        if (GLib.getenv('AI_PET_DEBUG') === '1') {
            // TEMP PREVIEW START
            const render = onChange;
            const title = 'Preview States (Temp)';
            const preview = new PopupMenu.PopupSubMenuMenuItem(title);
            menu.addMenuItem(preview);
            let liveProviders;
            let active = false;
            let resetId = 0;
            onChange = providers => {
                liveProviders = providers;
                if (!active)
                    render(providers);
            };

            const cancelReset = () => {
                if (resetId)
                    GLib.Source.remove(resetId);
                resetId = 0;
            };
            // disable() destroys the indicator, including this submenu and its actions.
            preview.connect('destroy', cancelReset);

            const quota = (label, windowDurationMins, remainingPercent) => ({
                label, windowDurationMins, remainingPercent, resetsAt: null,
            });
            const provider = (id, label, fiveHour, weekly) => ({
                id, label, status: 'ok', error: null, planType: null,
                windows: [
                    quota(id === 'codex' ? 'Primary' : 'Gemini 5h', 300, fiveHour),
                    quota(id === 'codex' ? 'Weekly' : 'Gemini Weekly', 10080, weekly),
                ],
            });
            const dragon = (fiveHour, weekly) => provider('codex', 'Codex', fiveHour, weekly);
            const cat = (fiveHour, weekly) => provider('antigravity', 'Antigravity', fiveHour, weekly);
            const idle = [dragon(85, 80), cat(82, 88)];
            const low = [dragon(15, 60), cat(18, 65)];
            const sleep = [dragon(0, 0), cat(0, 0)];
            const errors = idle.map(p => ({...p, status: 'error', error: 'Mock quota error', windows: []}));

            const select = (name, providers) => {
                cancelReset();
                active = providers !== null;
                preview.label.set_text(active ? `Preview · ${name}` : title);

                // Clear the previous skit and avoid treating a preset switch as a quota reset.
                const director = this._pet._director;
                director.stop();
                director.updateMoods({codex: 'idle', antigravity: 'idle'});
                if (this._pet.actor.visible)
                    director.start();
                render(active ? providers : liveProviders);
            };
            for (const [name, providers] of [
                ['Live Quota (Restore)', null],
                ['Both Idle (Full)', idle],
                ['Both Low (<25%)', low],
                ['Both Depleted (Sleep)', sleep],
                ['Both Error', errors],
                ['Dragon Idle + Cat Low', [idle[0], low[1]]],
                ['Dragon Low + Cat Idle', [low[0], idle[1]]],
                ['Dragon Sleep + Cat Idle', [sleep[0], idle[1]]],
                ['Dragon Idle + Cat Sleep', [idle[0], sleep[1]]],
            ])
                preview.menu.addAction(name, () => select(name, providers));

            const reset = 'Test Reset Celebration';
            preview.menu.addAction(reset, () => {
                select(reset, sleep);
                resetId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 750, () => {
                    resetId = 0;
                    render(idle);
                    return GLib.SOURCE_REMOVE;
                });
            });
            // TEMP PREVIEW END
        }

        this._store = new QuotaStore(onChange, () => {
            this._details.tick();
            this._pet.tick();
        }, (providers, announce) => {
            this._details.updateResets(providers);
            this._pet.updateResets(providers, announce);
        });
        this._store.start();
    }

    _refresh() {
        let process;
        try {
            const path = GLib.build_filenamev([GLib.get_home_dir(), '.config', 'ai-pet', 'collector.json']);
            const config = readJson(Gio.File.new_for_path(path));
            if (typeof config?.python !== 'string' || !GLib.path_is_absolute(config.python) ||
                typeof config.workspace !== 'string' || !GLib.path_is_absolute(config.workspace) ||
                typeof config.path !== 'string' || !config.path ||
                (config.agyBin !== null && typeof config.agyBin !== 'string'))
                throw new Error('Invalid collector configuration. Run scripts/install.sh.');

            const launcher = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDERR_PIPE});
            launcher.set_cwd(config.workspace);
            launcher.setenv('PATH', config.path, true);
            if (config.agyBin !== null)
                launcher.setenv('AGY_BIN', config.agyBin, true);
            process = launcher.spawnv([config.python, '-B', '-m', 'collector', '--once',
                '--output', this._store.path]);
        } catch (error) {
            Main.notifyError('AI Pet refresh failed', error.message);
            return;
        }

        this._refreshProcess = process;
        this._refreshCancel = new Gio.Cancellable();
        this._refreshItem.setSensitive(false);
        this._refreshItem.label.set_text('Refreshing…');
        process.communicate_utf8_async(null, this._refreshCancel, (child, result) => {
            if (this._refreshProcess !== process)
                return;
            this._refreshProcess = null;
            this._refreshCancel = null;
            this._refreshItem.label.set_text('Refresh Now');
            this._refreshItem.setSensitive(true);
            try {
                const [, , stderr] = child.communicate_utf8_finish(result);
                if (!child.get_successful())
                    throw new Error(stderr.trim() || 'Collector exited unsuccessfully');
            } catch (error) {
                Main.notifyError('AI Pet refresh failed', error.message);
            }
        });
    }

    disable() {
        if (this._refreshProcess) {
            const process = this._refreshProcess;
            this._refreshProcess = null;
            this._refreshCancel.cancel();
            this._refreshCancel = null;
            process.send_signal(15);
        }
        this._store?.destroy();
        this._store = null;
        this._pet?.destroy();
        this._pet = null;
        this._indicator?.destroy();
        this._indicator = null;
        this._summary = null;
        this._details = null;
        this._refreshItem = null;
    }
}
