import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {PetDirector} from './petDirector.js';
import {PetSprite} from './petSprite.js';
import {MARGIN, PetWalker} from './petWalker.js';
import {readJson} from './quotaStore.js';
import {fiveHourRemaining, lowRemaining, petMood, quotaCardProvider, QuotaDetails} from './quotaView.js';

const DEFAULT_PET_SIZE = 104;
export const MIN_PET_SIZE = 64;
export const MAX_PET_SIZE = 192;
export const PET_SIZE_STEP = 8;
const SNAP_DISTANCE = 24;
const DRAG_THRESHOLD = 6;
const CARD_WIDTH = 300;
const CARD_HIDE_DELAY_MS = 120;
const BUBBLE_WIDTH = 230;
const BUBBLE_GAP = 7;
const MOOD_LABELS = {idle: 'Ready', low: 'Low quota', depleted: 'Quota depleted', error: 'Quota error'};

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

export class PetActor {
    constructor(extensionDir, onSizeChanged) {
        const path = GLib.build_filenamev([GLib.get_home_dir(), '.config', 'ai-pet', 'ui-state.json']);
        this._stateFile = Gio.File.new_for_path(path);
        const {position, size, autoSkit, quietSkit, wanderMode, cardReminders} = this._readState();
        this._cardReminders = new Set(cardReminders);
        this._savedPosition = position;
        this._size = size;
        this.autoSkit = autoSkit;
        this.quietSkit = quietSkit;
        this.wanderMode = wanderMode;
        this._onSizeChanged = onSizeChanged;
        this._scrollDelta = 0;
        this._pointer = null;
        this._grab = null;
        this._pinnedProvider = null;
        this._cardProvider = null;
        this._providers = null;
        this._cardHideId = 0;
        this._dismissed = false;

        this._sprites = new Map();
        const assetsDir = extensionDir.get_child('assets');
        const rig = readJson(assetsDir.get_child('rig.json'));
        for (const id of ['codex', 'antigravity']) {
            const sprite = new PetSprite(assetsDir.get_child(id), id, size, rig[id]);
            const {actor} = sprite;
            const hoverSignal = actor.connect('notify::hover', () => {
                if (actor.hover)
                    this._dismissed = false;
                this._syncCard();
            });
            actor.can_focus = true;
            actor.accessible_role = Atk.Role.PUSH_BUTTON;
            actor.connect('captured-event', (_actor, event) => this._onEvent(event));
            actor.connect('key-press-event', (_actor, event) => {
                if ([Clutter.KEY_Return, Clutter.KEY_KP_Enter, Clutter.KEY_space].includes(event.get_key_symbol())) {
                    this.onInteract('headpat', id);
                    return Clutter.EVENT_STOP;
                }
                return Clutter.EVENT_PROPAGATE;
            });
            this._sprites.set(id, {sprite, hoverSignal});
        }

        this._details = new QuotaDetails();
        this._card = new St.ScrollView({
            child: this._details.actor,
            style_class: 'ai-pet-quota-card',
            clip_to_allocation: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
            reactive: true,
            track_hover: true,
            visible: false,
        });
        this._bubbles = new Map();
        for (const id of this._sprites.keys()) {
            const label = new St.Label({
                style_class: `ai-pet-speech-bubble ai-pet-speech-${id}`, visible: false, opacity: 0,
            });
            label.clutter_text.set_line_wrap(true);
            label.clutter_text.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR);
            label.clutter_text.set_ellipsize(Pango.EllipsizeMode.NONE);
            this._bubbles.set(id, {label, hideId: 0, active: false});
        }
        const sprites = Object.fromEntries([...this._sprites].map(([id, {sprite}]) => [id, sprite]));
        // The dragon remains the reference for the shared placement and visibility controls.
        this.actor = sprites.codex.actor;
        this._walker = new PetWalker(Object.values(sprites), () => this._director.onMeet());
        this._director = new PetDirector(sprites, {
            autoSkit, quietSkit,
            cardReminders: this._cardReminders,
            saveReminders: () => this._writeState(),
            say: (id, line, duration) => this._showBubble(id, line, duration),
            hideBubbles: () => this._hideBubbles(),
            onActivityChanged: () => this._syncWalker(),
        });
        for (const sprite of Object.values(sprites))
            Main.layoutManager.addTopChrome(sprite.actor);
        Main.layoutManager.addTopChrome(this._card);
        for (const {label} of this._bubbles.values())
            Main.layoutManager.addTopChrome(label);
        this._director.start();
        const reposition = () => {
            this._walker.pause();
            const cancelledDrag = this._cancelPointer();
            this._restorePosition(!cancelledDrag);
        };
        this._monitorSignal = Main.layoutManager.connect('monitors-changed', reposition);
        this._workAreaSignal = global.display.connect('workareas-changed', reposition);
        this._escapeSignal = global.stage.connect('captured-event', (_stage, event) => {
            if (!this._pointer && (this._card.visible || [...this._bubbles.values()].some(({label}) => label.visible)) &&
                event.type() === Clutter.EventType.KEY_PRESS && event.get_key_symbol() === Clutter.KEY_Escape) {
                this._pinnedProvider = null;
                this._dismissed = true;
                this._director.dismiss();
                this._syncCard();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
        this._cardHoverSignal = this._card.connect('notify::hover', () => this._syncCard());
        this._restorePosition();
    }

    renderState(providers) {
        this._providers = new Map();
        const moods = {};
        for (const provider of providers) {
            this._providers.set(provider.id, provider);
            const mood = petMood(provider);
            moods[provider.id] = mood;
            this._sprites.get(provider.id).sprite.setMood(mood);
            this._sprites.get(provider.id).sprite.actor.accessible_name = `${provider.label} (${MOOD_LABELS[mood]})`;
        }

        this._syncCard();
        this._director.updateMoods(moods, this._providers.get('codex').resetCards);
    }

    updateResets(providers, announce) {
        this._details.updateResets(providers);
        this._director.updateResets(providers, announce);
        if (this._card.visible)
            this._positionCard();
    }

    tick() {
        this._details.tick();
    }

    onInteract(kind, providerId) {
        if (kind === 'pin') {
            this._pinnedProvider = this._pinnedProvider === providerId ? null : providerId;
            this._dismissed = false;
            this._syncCard();
        } else if (kind === 'headpat') {
            const provider = this._providers.get(providerId);
            const remaining = petMood(provider) === 'low'
                ? lowRemaining(provider) : fiveHourRemaining(provider);
            this._syncCard();
            this._director.headpat(providerId, remaining);
        }
    }

    playSkit() {
        this._director.playSkit();
    }

    setAutoSkit(enabled) {
        this.autoSkit = enabled;
        this._director.setAutoSkit(enabled);
        this._writeState();
    }

    setQuietSkit(enabled) {
        this.quietSkit = enabled;
        this._director.setQuietSkit(enabled);
        this._writeState();
    }

    setWanderMode(enabled) {
        this.wanderMode = enabled;
        this._syncWalker();
        this._writeState();
    }

    setVisible(visible) {
        if (!visible)
            this._walker.pause();
        this.actor.visible = visible;
        if (!visible)
            this._director.stop();
        if (this._cancelPointer())
            this._restorePosition();
        this._scrollDelta = 0;
        this._pinnedProvider = null;
        for (const {sprite} of this._sprites.values())
            sprite.setVisible(visible);
        if (visible)
            this._director.start();
        this._syncCard();
    }

    get size() {
        return this._size;
    }

    setSize(size) {
        const previous = this.size;
        if (size === previous)
            return;

        this._walker.pause();
        if (this._cancelPointer())
            this._restorePosition();
        const {x, y} = this.actor;
        const area = this._workArea(x + previous / 2, y + previous / 2);
        this._size = size;

        for (const {sprite} of this._sprites.values())
            sprite.setSize(size);

        if (area) {
            const right = area.x + area.width - MARGIN;
            const bottom = area.y + area.height - MARGIN;
            const anchoredX = px => px + 2 * previous >= right ? right - 2 * size : px;
            const anchoredY = py => py + previous >= bottom ? bottom - size : py;
            if (this._savedPosition)
                this._savedPosition = this._fitPosition(anchoredX(this._savedPosition.x),
                    anchoredY(this._savedPosition.y), area);
            const cat = this._sprites.get('antigravity').sprite.actor;
            if (cat.y === y && Math.abs(cat.x - x) === previous) {
                const left = anchoredX(Math.min(x, cat.x));
                const catFirst = cat.x < x;
                this.actor.set_position(catFirst ? left + size : left, anchoredY(y));
                cat.set_position(catFirst ? left : left + size, anchoredY(y));
            } else {
                for (const {sprite: {actor}} of this._sprites.values())
                    actor.set_position(actor.x + previous >= right ? right - size : actor.x, anchoredY(actor.y));
            }
        }
        this._walker.setArea(area, this.actor.x, size);
        this._syncCard();
        this._onSizeChanged(size);
        this._writeState();
    }

    _readState() {
        try {
            const state = readJson(this._stateFile);
            if (state !== null) {
                const {x, y, size = DEFAULT_PET_SIZE, autoSkit = true, quietSkit = false, wanderMode = true} = state;
                const hasPosition = x !== undefined || y !== undefined;
                if ((hasPosition || state.size === undefined) && (!Number.isFinite(x) || !Number.isFinite(y)))
                    throw new Error('Expected coordinates x and y for a saved position');
                if (!Number.isFinite(size) || size < MIN_PET_SIZE || size > MAX_PET_SIZE)
                    throw new Error(`Expected pet size from ${MIN_PET_SIZE} to ${MAX_PET_SIZE}px`);
                if (typeof autoSkit !== 'boolean' || typeof quietSkit !== 'boolean')
                    throw new Error('Expected boolean skit settings');
                if (typeof wanderMode !== 'boolean')
                    throw new Error('Expected boolean Wander Mode setting');
                return {
                    position: hasPosition ? {x, y} : null,
                    cardReminders: Array.isArray(state.cardReminders)
                        ? state.cardReminders.filter(t => Number.isSafeInteger(t) && t > Date.now() / 1000) : [],
                    size: MIN_PET_SIZE + Math.round((size - MIN_PET_SIZE) / PET_SIZE_STEP) * PET_SIZE_STEP,
                    autoSkit, quietSkit, wanderMode,
                };
            }
        } catch (error) {
            if (!(error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)))
                Main.notifyError('AI Pet UI state could not be loaded', error.message);
        }
        return {position: null, size: DEFAULT_PET_SIZE, autoSkit: true, quietSkit: false, wanderMode: true};
    }

    _writeState() {
        const parent = this._stateFile.get_parent().get_path();
        try {
            if (GLib.mkdir_with_parents(parent, 0o700) !== 0)
                throw new Error(`Cannot create ${parent}`);
            const state = {...this._savedPosition, size: this.size,
                cardReminders: [...this._cardReminders],
                autoSkit: this.autoSkit, quietSkit: this.quietSkit, wanderMode: this.wanderMode};
            this._stateFile.replace_contents(
                JSON.stringify(state) + '\n', null, false, Gio.FileCreateFlags.PRIVATE, null);
        } catch (error) {
            Main.notifyError('AI Pet UI state could not be saved', error.message);
        }
    }

    _workArea(x, y) {
        const layout = Main.layoutManager;
        const monitor = layout.findMonitorForPoint(Math.round(x), Math.round(y)) ?? layout.primaryMonitor;
        return monitor ? layout.getWorkAreaForMonitor(monitor.index) : null;
    }

    _fitPosition(x, y, area, snap = false) {
        const left = area.x + MARGIN;
        const top = area.y + MARGIN;
        const right = Math.max(left, area.x + area.width - 2 * this.size - MARGIN);
        const bottom = Math.max(top, area.y + area.height - this.size - MARGIN);
        x = clamp(x, left, right);
        y = clamp(y, top, bottom);
        if (snap) {
            if (x - left < SNAP_DISTANCE)
                x = left;
            else if (right - x < SNAP_DISTANCE)
                x = right;
            if (y - top < SNAP_DISTANCE)
                y = top;
            else if (bottom - y < SNAP_DISTANCE)
                y = bottom;
        }
        return {x: Math.round(x), y: Math.round(y)};
    }

    _place(x, y, area, snap = false) {
        const position = this._fitPosition(x, y, area, snap);
        this.actor.set_position(position.x, position.y);
        this._sprites.get('antigravity').sprite.actor.set_position(position.x + this.size, position.y);
    }

    _restorePosition(keepCurrent = false) {
        const primary = Main.layoutManager.primaryMonitor;
        if (!primary) {
            this._walker.setArea(null, 0, this.size);
            this._syncCard();
            return;
        }
        const position = this._savedPosition;
        const area = position ? this._workArea(position.x, position.y)
            : Main.layoutManager.getWorkAreaForMonitor(primary.index);
        const {x, y} = position ?? {
            x: area.x + area.width - 2 * this.size - MARGIN,
            y: area.y + area.height - this.size - MARGIN,
        };
        if (!keepCurrent)
            this._place(x, y, area);
        else if (this._walker.atBottom)
            this.actor.y = area.y + area.height - this.size - MARGIN;
        this._walker.setArea(area, this.actor.x, this.size);
        this._syncCard();
    }

    _syncWalker() {
        const blocked = !this.actor.visible || !this.wanderMode ||
            this._pointer !== null || this._director.busy;
        const pinned = this._sprites.get(this._pinnedProvider)?.sprite;
        const card = this._card.visible ? this._sprites.get(this._cardProvider?.id)?.sprite : null;
        this._walker.sync(blocked, sprite => sprite.actor.hover || sprite === pinned || sprite === card);
    }

    _syncCard(waitForHover = true) {
        this._syncWalker();
        if (this._cardHideId) {
            GLib.Source.remove(this._cardHideId);
            this._cardHideId = 0;
        }
        if (!this.actor.visible || this._pointer || this._dismissed || !this._providers) {
            this._hideCard();
            return;
        }
        const hovered = [...this._sprites].find(([, {sprite}]) => sprite.actor.hover)?.[0];
        const cardHovered = this._card.hover && this._card.visible;
        if (waitForHover && !hovered && !cardHovered && this._card.visible &&
            this._cardProvider.id !== this._pinnedProvider) {
            // The sprite can lose hover before the card receives it.
            this._cardHideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, CARD_HIDE_DELAY_MS, () => {
                this._cardHideId = 0;
                this._syncCard(false);
                return GLib.SOURCE_REMOVE;
            });
            this._positionCard();
            this._positionBubbles();
            return;
        }
        const providerId = hovered ?? (cardHovered ? this._cardProvider.id : this._pinnedProvider);
        if (!providerId) {
            this._hideCard();
            return;
        }
        const provider = this._providers.get(providerId);
        if (provider !== this._cardProvider) {
            this._details.render([quotaCardProvider(provider)]);
            this._cardProvider = provider;
        }
        this._positionCard();
        this._positionBubbles();
    }

    _positionCard() {
        const actor = this._sprites.get(this._cardProvider.id).sprite.actor;
        const petLeft = actor.x + actor.translation_x;
        const petTop = actor.y + actor.translation_y;
        const size = this.size;
        const petBottom = petTop + size;
        const area = this._workArea(petLeft + size / 2, petTop + size / 2);
        if (!area)
            return;
        const left = area.x + MARGIN;
        const right = area.x + area.width - MARGIN;
        const top = area.y + MARGIN;
        const bottom = area.y + area.height - MARGIN;
        const width = Math.min(CARD_WIDTH, right - left);
        this._card.set_height(-1);
        const [, naturalHeight] = this._card.get_preferred_height(width);
        const above = petTop - top;
        const below = bottom - petBottom;
        const height = Math.min(Math.ceil(naturalHeight), Math.max(above, below));
        const x = clamp(petLeft + size / 2 - width / 2, left, right - width);
        const y = above >= below ? petTop - height : petBottom;
        this._card.set_position(Math.round(x), Math.round(y));
        this._card.set_size(width, height);
        this._card.show();
        this._syncWalker();
    }

    _hideCard() {
        this._card.hide();
        this._syncWalker();
        this._positionBubbles();
    }

    _showBubble(providerId, line, duration) {
        const bubble = this._bubbles.get(providerId);
        this._hideBubble(bubble);
        const {label} = bubble;
        label.set_text(line);
        bubble.active = true;
        this._positionBubbles();
        label.ease({opacity: 255, duration: 160, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        bubble.hideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, duration, () => {
            bubble.hideId = 0;
            label.ease({
                opacity: 0, duration: 200, mode: Clutter.AnimationMode.EASE_IN_QUAD,
                onComplete: () => {
                    this._hideBubble(bubble);
                    this._positionBubbles();
                },
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    _positionBubbles() {
        const size = this.size;
        const obstacles = this._card.visible ? [this._card] : [];
        const pets = [...this._sprites.values()].map(({sprite}) => sprite.actor);
        for (const [id, {label, active}] of this._bubbles) {
            if (!active)
                continue;
            const actor = this._sprites.get(id).sprite.actor;
            const petX = actor.x + actor.translation_x;
            const petY = actor.y + actor.translation_y;
            const area = this._workArea(petX + size / 2, petY + size / 2);
            if (!area) {
                label.hide();
                continue;
            }
            const left = area.x + MARGIN;
            const top = area.y + MARGIN;
            const right = area.x + area.width - MARGIN;
            const bottom = area.y + area.height - MARGIN;
            label.set_width(-1);
            const [, naturalWidth] = label.get_preferred_width(-1);
            const width = Math.min(BUBBLE_WIDTH, Math.ceil(naturalWidth), right - left);
            const [, naturalHeight] = label.get_preferred_height(width);
            const height = Math.ceil(naturalHeight);
            const isDragon = id === 'codex';
            const anchorX = petX + size / 2 - (isDragon ? 0.65 : 0.35) * width;
            const anchorY = petY - height - BUBBLE_GAP;
            const place = blockers => {
                // Compare the anchor with positions along the work area and obstacle edges.
                const xs = [anchorX, left, right - width];
                const ys = [anchorY, petY + size + BUBBLE_GAP, top, bottom - height];
                for (const block of blockers) {
                    xs.push(block.x - width - BUBBLE_GAP, block.x + block.width + BUBBLE_GAP);
                    ys.push(block.y - height - BUBBLE_GAP, block.y + block.height + BUBBLE_GAP);
                }
                let best = null;
                let distance = Infinity;
                for (const px of xs) {
                    for (const py of ys) {
                        const x = Math.round(clamp(px, left, right - width));
                        const y = Math.round(clamp(py, top, bottom - height));
                        if (x + width > right || y + height > bottom || blockers.some(block =>
                            x < block.x + block.width + BUBBLE_GAP && x + width + BUBBLE_GAP > block.x &&
                            y < block.y + block.height + BUBBLE_GAP && y + height + BUBBLE_GAP > block.y))
                            continue;
                        const offset = Math.hypot(x - anchorX, y - anchorY);
                        if (offset < distance) {
                            distance = offset;
                            best = {x, y, width, height};
                        }
                    }
                }
                return best;
            };
            const position = place([...pets, ...obstacles]) ?? place(obstacles);
            if (position) {
                label.set_width(width);
                label.set_position(position.x, position.y);
                label.show();
                obstacles.push(position);
            } else {
                label.hide();
            }
        }
    }

    _hideBubble(bubble) {
        if (bubble.hideId) {
            GLib.Source.remove(bubble.hideId);
            bubble.hideId = 0;
        }
        bubble.active = false;
        bubble.label.remove_all_transitions();
        bubble.label.hide();
        bubble.label.opacity = 0;
    }

    _hideBubbles() {
        for (const bubble of this._bubbles.values())
            this._hideBubble(bubble);
    }

    _cancelPointer(cancelDrag = true) {
        if (this._grab) {
            const grab = this._grab;
            this._grab = null;
            grab.disconnect(this._grabSignal);
            grab.dismiss();
        }
        const pointer = this._pointer;
        this._pointer = null;
        const cancelledDrag = cancelDrag && pointer !== null && pointer.dragged;
        if (cancelledDrag)
            this._director.endDrag(0, true);
        return cancelledDrag;
    }

    _onEvent(event) {
        const type = event.type();
        if (type === Clutter.EventType.SCROLL && !this._pointer)
            return this._onScroll(event);
        if (!this._pointer && type === Clutter.EventType.BUTTON_PRESS) {
            const button = event.get_button();
            if (button === Clutter.BUTTON_MIDDLE) {
                this.playSkit();
                return Clutter.EVENT_STOP;
            }
            const source = global.stage.get_event_actor(event);
            const providerId = [...this._sprites].find(([, {sprite}]) => sprite.actor.contains(source))?.[0];
            if (!providerId)
                return Clutter.EVENT_PROPAGATE;
            const selected = this._sprites.get(providerId).sprite.actor;
            if (button === Clutter.BUTTON_SECONDARY) {
                selected.grab_key_focus();
                this.onInteract('pin', providerId);
                return Clutter.EVENT_STOP;
            }
            if (button !== Clutter.BUTTON_PRIMARY)
                return Clutter.EVENT_PROPAGATE;
            const [x, y] = event.get_coords();
            this._pointer = {
                x, y, originX: selected.x + selected.translation_x - (providerId === 'codex' ? 0 : this.size),
                originY: selected.y + selected.translation_y, providerId, dragged: false,
                lastX: x, lastTime: event.get_time(), distance: 0,
            };
            this._grab = global.stage.grab(selected);
            this._grabSignal = this._grab.connect('notify::revoked', () => {
                this._cancelPointer();
                this._restorePosition();
            });
            selected.grab_key_focus();
            this._syncCard();
            return Clutter.EVENT_STOP;
        }

        const pointer = this._pointer;
        if (!pointer)
            return Clutter.EVENT_PROPAGATE;
        if (type === Clutter.EventType.KEY_PRESS && event.get_key_symbol() === Clutter.KEY_Escape) {
            this._cancelPointer();
            this._pinnedProvider = null;
            this._dismissed = true;
            this._director.dismiss();
            this._restorePosition();
            return Clutter.EVENT_STOP;
        }
        if (type === Clutter.EventType.MOTION ||
            (type === Clutter.EventType.BUTTON_RELEASE && event.get_button() === Clutter.BUTTON_PRIMARY)) {
            const [x, y] = event.get_coords();
            const dx = x - pointer.x;
            const dy = y - pointer.y;
            if (!pointer.dragged && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
                pointer.dragged = true;
                for (const {sprite} of this._sprites.values())
                    sprite.actor.translation_y = 0;
                this._director.beginDrag();
            }
            const release = type === Clutter.EventType.BUTTON_RELEASE;
            const area = this._workArea(x, y);
            if (pointer.dragged) {
                if (area) {
                    this._place(pointer.originX + dx, pointer.originY + dy, area, release);
                    pointer.distance = Math.max(pointer.distance,
                        Math.hypot(this.actor.x - pointer.originX, this.actor.y - pointer.originY));
                }
                if (!release) {
                    const time = event.get_time();
                    const velocity = (x - pointer.lastX) / Math.max(1, time - pointer.lastTime);
                    this._director.dragTilt(clamp(velocity * 10, -15, 15));
                    pointer.lastX = x;
                    pointer.lastTime = time;
                }
            }

            if (release) {
                this._cancelPointer(false);
                if (!pointer.dragged) {
                    this.onInteract('headpat', pointer.providerId);
                } else {
                    this._walker.setArea(area, this.actor.x, this.size);
                    this._savedPosition = {x: this.actor.x, y: this.actor.y};
                    this._writeState();
                    this._director.endDrag(pointer.distance);
                    this._syncCard();
                }
            }
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _onScroll(event) {
        if (!(event.get_state() & Clutter.ModifierType.CONTROL_MASK)) {
            this._scrollDelta = 0;
            return Clutter.EVENT_PROPAGATE;
        }
        if (event.get_flags() & Clutter.EventFlags.FLAG_POINTER_EMULATED)
            return Clutter.EVENT_PROPAGATE;

        const direction = event.get_scroll_direction();
        let steps;
        if (direction === Clutter.ScrollDirection.SMOOTH) {
            const [, dy] = event.get_scroll_delta();
            this._scrollDelta += dy;
            steps = Math.trunc(this._scrollDelta);
            this._scrollDelta -= steps;
            if (event.get_scroll_finish_flags() & Clutter.ScrollFinishFlags.VERTICAL)
                this._scrollDelta = 0;
        } else if (direction === Clutter.ScrollDirection.UP || direction === Clutter.ScrollDirection.DOWN) {
            this._scrollDelta = 0;
            steps = direction === Clutter.ScrollDirection.UP ? -1 : 1;
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        this.setSize(clamp(this.size - steps * PET_SIZE_STEP, MIN_PET_SIZE, MAX_PET_SIZE));
        return Clutter.EVENT_STOP;
    }

    destroy() {
        this.setVisible(false);
        for (const {sprite, hoverSignal} of this._sprites.values()) {
            sprite.actor.disconnect(hoverSignal);
            sprite.destroy();
        }
        this._card.disconnect(this._cardHoverSignal);
        global.stage.disconnect(this._escapeSignal);
        Main.layoutManager.disconnect(this._monitorSignal);
        global.display.disconnect(this._workAreaSignal);
        for (const {label} of this._bubbles.values())
            label.destroy();
        this._card.destroy();
    }
}
