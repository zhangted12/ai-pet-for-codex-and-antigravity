import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

const BODY_FRAMES = {idle: 'body_idle', low: 'body_low', depleted: 'depleted', error: 'error'};
const FRAMES = [...Object.values(BODY_FRAMES), 'body_blink', 'body_happy', 'body_low_blink',
    'body_low_fluster', 'body_drag', 'body_jealous'];
const WALK_FRAMES = ['walk_1', 'walk_2', 'walk_3', 'walk_4'];
const LOW_WALK_FRAMES = WALK_FRAMES.map(frame => `low_${frame}`);
const FADE = {duration: 180, mode: Clutter.AnimationMode.EASE_IN_OUT_SINE};
const WALK_FADE = {...FADE, duration: 150};
const REST = {scale_x: 1, scale_y: 1, translation_y: 0, rotation_angle_z: 0};
const BLINK_DURATION = 150;
const FLIGHT_PARTS = {
    wing_left: {angle: 12, halfCycle: 340, wing: true},
    wing_right: {angle: -12, halfCycle: 340, wing: true},
    tail: {angle: 11, halfCycle: 620},
    ahoge: {angle: 9, halfCycle: 470},
};
const LOW_PARTS = {
    wing_left: {angle: 4.5, halfCycle: 370},
    wing_right: {angle: -4.5, halfCycle: 415},
    tail: {angle: 5, halfCycle: 670},
    ahoge: {angle: 4, halfCycle: 260},
};
const CHARACTERS = {
    codex: {
        sleepInhale: 2450,
        sway: 1, inhale: 1600, lift: 2.5, stretch: 1.025, inward: 1,
        parts: {
            wing_left: {angle: 8, halfCycle: 725, excitedAngle: 13, excitedHalfCycle: 235, wing: true},
            wing_right: {angle: -8, halfCycle: 725, excitedAngle: -13, excitedHalfCycle: 235, wing: true},
            tail: {angle: 7, halfCycle: 1050, excitedAngle: 12, excitedHalfCycle: 360},
            ahoge: {angle: 8, halfCycle: 900, excitedAngle: 13, excitedHalfCycle: 305},
        },
        quota: {
            idle: percent => percent === null ? '暂时查不到五小时额度。慢慢来，我陪你。'
                : `五小时额度还剩 ${percent}%。慢慢来，我陪你。`,
            low: percent => `只剩 ${percent}% 了。先把额度留给要紧事，好吗？`,
            depleted: () => '额度用完了。趁重置前，陪我歇一会儿吧。',
            error: () => '唔，暂时查不到额度。等有消息了再告诉你。',
        },
        lines: [
            '咳……就准你再摸一下。翅膀可不许碰。',
            '尾巴摇了？只是这儿风有点大。',
            '辛苦了，靠着我的翅膀歇一会儿吧。',
            '发饰歪了吗？那就麻烦你帮我扶一下。',
        ],
    },
    antigravity: {
        sleepInhale: 2100,
        sway: 1.5, inhale: 1150, lift: 3, stretch: 1.035, inward: -1,
        parts: {
            tail: {angle: 12, halfCycle: 575, excitedAngle: 15, excitedHalfCycle: 245},
            ahoge: {angle: 9, halfCycle: 700, excitedAngle: 14, excitedHalfCycle: 290},
        },
        quota: {
            idle: percent => percent === null ? '暂时查不到五小时额度，来摸摸我的尾巴吧！'
                : `五小时额度还有 ${percent}%！尾巴已经摇起来啦！`,
            low: percent => `喵呜，只剩 ${percent}%！咱们挑最重要的做！`,
            depleted: () => '额度见底啦！等它重置的工夫，来陪我打个盹吧～',
            error: () => '咦，额度藏哪儿了？我的雷达没扫到喵！',
        },
        lines: [
            '摸到开关了！呼噜呼噜～',
            '这边这边！另一只耳朵也要！',
            '尾巴摇得太快？那是开心过载啦！',
            '刚充满摸摸能量！看我原地蹦一下！',
        ],
    },
};

function randomDelay(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

export class PetSprite {
    constructor(directory, id, size, joints) {
        this._character = CHARACTERS[id];
        this._flies = id === 'codex';
        const frames = this._flies ? FRAMES : [...FRAMES, ...WALK_FRAMES, ...LOW_WALK_FRAMES];
        const idleParts = Object.keys(this._character.parts);
        const parts = [...idleParts, ...idleParts.map(name => `low_${name}`)];
        this._icons = Object.fromEntries([...frames, ...parts].map(frame =>
            [frame, new Gio.FileIcon({file: directory.get_child(`${frame}.png`)})]));
        this._rig = new Clutter.Actor({
            layout_manager: new Clutter.BinLayout(), width: size, height: size,
        });
        this._rig.set_pivot_point(0.5, 1);
        this._flip = new Clutter.Actor({
            layout_manager: new Clutter.BinLayout(), width: size, height: size,
        });
        this._flip.set_pivot_point(0.5, 0.5);
        this._rig.add_child(this._flip);
        // Keep the hit area stationary while the rig floats or hops.
        this.actor = new St.Bin({
            child: this._rig, width: size, height: size, reactive: true, track_hover: true,
        });
        const icon = (frame, opacity) => new St.Icon({
            gicon: this._icons[frame], icon_size: size, width: size, height: size, opacity,
        });
        this._bodyBase = icon('error', 255);
        this._bodyOverlay = icon('body_idle', 0);
        this._bodyBase.set_pivot_point(0.5, 0.5);
        this._bodyOverlay.set_pivot_point(0.5, 0.5);
        this._parts = new Map();
        for (const name of parts) {
            const joint = joints?.[name];
            if (!joint || ![joint.pivotX, joint.pivotY].every(
                value => Number.isFinite(value) && value >= 0 && value <= 1))
                throw new Error(`Invalid rig pivot for ${id}/${name}`);
            const part = icon(name, 0);
            part.set_pivot_point(joint.pivotX, joint.pivotY);
            this._parts.set(name, part);
            if (name !== 'ahoge')
                this._flip.add_child(part);
        }
        this._flip.add_child(this._bodyBase);
        this._flip.add_child(this._bodyOverlay);
        this._flip.add_child(this._parts.get('ahoge'));
        this._timers = new Map();
        this._action = null;
        this._resetWalking();
        this._direction = -1;
        this._mood = 'error';
        this._visible = true;
        this._line = 0;
    }

    setSize(size) {
        this.actor.set_size(size, size);
        this._rig.set_size(size, size);
        this._flip.set_size(size, size);
        for (const icon of this._flip.get_children()) {
            icon.icon_size = size;
            icon.set_size(size, size);
        }
    }

    setFacing(direction) {
        if (direction === this._direction)
            return;
        this._direction = direction;
        if (!this._walking)
            return;
        if (this._flies)
            this._tilt();
        else if (!this._passing)
            this._flip.scale_x = -direction;
    }

    setWalking(active, slow = false) {
        if (!active) {
            if (this._walking)
                this._resumeMood();
            return;
        }
        if (!this._visible || this._mood === 'depleted' || this._action ||
            (this._walking && this._slow === slow))
            return;
        const starting = !this._walking;
        this._walking = true;
        this._slow = slow;
        if (this._flies)
            this._fly();
        else if (starting)
            this._startStride();
    }

    _resetWalking() {
        this._walking = false;
        this._passing = false;
    }

    _tilt() {
        this._rig.ease({...FADE, rotation_angle_z: this._direction * (this._slow ? 3.5 : 5.5)});
    }

    _fly() {
        this._clearMoodTimers();
        this._rig.remove_all_transitions();
        const low = this._mood === 'low';
        this._showBody(low ? 'body_low' : 'body_idle');
        this._moveParts('flight');
        this._scheduleBlink(low);
        this._rig.ease({...FADE, scale_x: 1, scale_y: 1, translation_x: 0});
        this._bob();
        this._tilt();
    }

    _bob() {
        // Change altitude without restarting the wingbeats or tilt.
        const height = this._passing ? -16 : this._slow ? -5 : -9;
        this._loop(this._rig, {translation_y: height - 2.5}, {translation_y: height + 2.5},
            this._slow ? 880 : 680);
    }

    setPassing(active) {
        if (!this._walking || this._passing === active)
            return;
        this._passing = active;
        if (this._flies) {
            this._bob();
        } else if (active) {
            this._cancelTimer('stride');
            this._rig.ease({...FADE, ...REST});
            this._showBody('body_drag', false);
            this._moveParts('drag');
        } else {
            this._startStride();
        }
    }

    _startStride() {
        this._clearMoodTimers();
        this._rig.remove_all_transitions();
        this._rig.ease({...FADE, scale_x: 1, scale_y: 1, translation_x: 0, rotation_angle_z: 0});
        this._moveParts('walk', false);
        this._stride = 0;
        this._step(true);
    }

    _step(animate = false) {
        const low = this._mood === 'low' || this._slow;
        const frames = low ? LOW_WALK_FRAMES : WALK_FRAMES;
        const interval = low ? 225 : 155;
        const lift = low ? -1 : -1.5;
        this._showBody(frames[this._stride], animate, -this._direction);
        this._rig.ease({translation_y: this._stride % 2 ? lift : 0,
            duration: Math.round(interval * 0.55), mode: FADE.mode});
        this._stride = (this._stride + 1) % frames.length;
        this._after('stride', interval, () => this._step());
    }

    get mood() {
        return this._mood;
    }

    setMood(mood) {
        if (this._mood === mood)
            return;
        this._mood = mood;
        if (this._walking) {
            if (mood === 'depleted')
                this.setWalking(false);
            else {
                this._slow = mood === 'low';
                if (this._flies)
                    this._fly();
            }
        } else if (this._visible && !this._action) {
            this._resumeMood();
        }
    }

    setVisible(visible) {
        if (this._visible === visible)
            return;
        this._visible = visible;
        this.actor.visible = visible;
        if (visible) {
            this._resumeMood(false);
            return;
        }

        this._clearTimers();
        this._action = null;
        this._resetWalking();
        this._flip.remove_all_transitions();
        this._flip.scale_x = 1;
        this._flip.translation_x = 0;
        this._rig.remove_all_transitions();
        this._rig.set({...REST, translation_x: 0});
        this._bodyBase.remove_all_transitions();
        this._bodyOverlay.remove_all_transitions();
        for (const part of this._parts.values()) {
            part.remove_all_transitions();
            part.set({rotation_angle_z: 0, scale_x: 1, scale_y: 1});
        }
    }

    headpat(remaining) {
        this.setReaction('happy', 2400);

        const {quota, lines} = this._character;
        const index = this._line;
        this._line = (index + 1) % (lines.length + 1);
        return index === 0 ? quota[this._mood](remaining) : lines[index - 1];
    }

    setDragging(active) {
        if (!this._visible)
            return;
        if (active)
            this._startAction('drag', 'body_drag');
        else if (this._action === 'drag')
            this._resumeMood();
    }

    setDragTilt(degrees) {
        if (this._action === 'drag')
            this._rig.ease({rotation_angle_z: degrees, duration: 75,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    setReaction(kind, durationMs, inward = this._character.inward) {
        if (!this._visible)
            return;
        const motion = kind === 'celebrate' ? 'happy' : kind;
        const frame = motion === 'nod' ? BODY_FRAMES[this._mood] : `body_${motion}`;
        this._startAction(motion, frame);
        if (motion === 'happy') {
            this._hop({squash: [1.09, 0.90], stretch: [0.96, 1.08], lift: -8,
                riseTime: 155, settleTime: 255});
        } else if (motion === 'jealous') {
            this._rig.ease({...FADE, rotation_angle_z: -2 * this._character.inward});
            this._shiver();
        } else {
            const angles = [3, 6, 2, 6, 0];
            const next = index => {
                if (index < angles.length)
                    this._rig.ease({...FADE, duration: 145, rotation_angle_z: angles[index] * inward,
                        translation_y: index === 1 || index === 3 ? 2 : 0,
                        onComplete: () => next(index + 1)});
            };
            next(0);
        }
        this._after('reaction', durationMs, () => this._resumeMood());
    }

    nudge(dx, durationMs) {
        if (!this._visible)
            return;
        this._flip.remove_all_transitions();
        const travel = Math.min(220, Math.floor(durationMs / 2));
        this._flip.ease({...FADE, translation_x: dx, duration: travel});
        this._after('nudge', durationMs - travel, () =>
            this._flip.ease({...FADE, translation_x: 0, duration: travel}));
    }

    clearAction() {
        this._cancelTimer('nudge');
        this._flip.remove_all_transitions();
        this._flip.translation_x = 0;
        if (this._action)
            this._resumeMood();
    }

    land() {
        if (!this._visible)
            return;
        this._startAction('land', BODY_FRAMES[this._mood]);
        this._hop({squash: [1.06, 0.94], stretch: [0.99, 1.025], lift: -3,
            riseTime: 120, settleTime: 150});
        this._after('reaction', 355, () => this._resumeMood());
    }

    _startAction(motion, frame) {
        this._clearMoodTimers();
        this._resetWalking();
        this._action = motion;
        this._rig.remove_all_transitions();
        this._rig.set({...REST, translation_x: 0});
        this._showBody(frame, motion !== 'drag');
        this._moveParts(motion === 'land' ? this._mood : motion);
    }

    _hop({squash, stretch, lift, riseTime, settleTime}) {
        const mode = Clutter.AnimationMode.EASE_OUT_QUAD;
        this._rig.ease({
            ...REST, scale_x: squash[0], scale_y: squash[1], duration: 85, mode,
            onComplete: () => this._rig.ease({
                scale_x: stretch[0], scale_y: stretch[1], translation_y: lift, duration: riseTime, mode,
                onComplete: () => this._rig.ease({
                    ...REST, duration: settleTime, mode: FADE.mode,
                }),
            }),
        });
    }

    get _bodyFade() {
        return this._walking && !this._flies ? WALK_FADE : FADE;
    }

    _showBody(frame, animate = true, facing = 1) {
        const gicon = this._icons[frame];
        const current = this._bodyBase;
        const other = this._bodyOverlay;
        const previous = this._flip.scale_x;
        this._flip.scale_x = facing;
        if (animate && current.gicon === gicon)
            return;
        current.remove_all_transitions();
        other.remove_all_transitions();
        if (!animate) {
            current.scale_x = 1;
            current.gicon = gicon;
            current.opacity = 255;
            other.opacity = 0;
            return;
        }

        // On interruption, reuse an already visible target or keep the stronger outgoing frame.
        const useOther = other.gicon === gicon || current.opacity >= other.opacity;
        const [incoming, outgoing] = useOther ? [other, current] : [current, other];
        if (incoming.gicon !== gicon) {
            incoming.opacity = 0;
            incoming.gicon = gicon;
        }
        // Keep the outgoing pose facing the same way throughout the cross-fade.
        outgoing.scale_x *= previous * facing;
        incoming.scale_x = 1;
        this._flip.set_child_above_sibling(incoming, outgoing);
        this._bodyBase = incoming;
        this._bodyOverlay = outgoing;
        outgoing.ease({...this._bodyFade, opacity: 0});
        incoming.ease({...this._bodyFade, opacity: 255});
    }

    _loop(actor, from, to, duration) {
        // Blend into the first endpoint from the current pose before looping.
        actor.ease({
            ...FADE, ...from,
            onComplete: () => actor.ease({
                ...to, duration, mode: FADE.mode, autoReverse: true, repeatCount: -1,
            }),
        });
    }

    _moveParts(motion, animate = true) {
        const excited = ['happy', 'drag', 'jealous'].includes(motion);
        const flustered = motion === 'fluster';
        const flying = motion === 'flight';
        const mood = flying || motion === 'nod' ? this._mood : motion;
        const low = mood === 'low' || flustered;
        const fade = motion === 'low' ? this._bodyFade : FADE;
        for (const [frame, part] of this._parts) {
            part.remove_all_transitions();
            const lowPart = frame.startsWith('low_');
            const active = lowPart ? low : excited || mood === 'idle' || (flying && !low);
            const opacity = active ? 255 : 0;
            if (animate)
                part.ease({...fade, opacity});
            else
                part.opacity = opacity;
            if (!active)
                continue;

            const name = lowPart ? frame.slice(4) : frame;
            if (lowPart && !flying) {
                const {angle, halfCycle} = LOW_PARTS[name];
                const amplitude = flustered ? angle * 1.35 : angle;
                this._loop(part, {scale_x: 1, rotation_angle_z: -amplitude}, {rotation_angle_z: amplitude},
                    flustered ? Math.round(halfCycle * 0.58) : halfCycle);
                continue;
            }

            const {angle, halfCycle, excitedAngle, excitedHalfCycle, wing} =
                flying ? FLIGHT_PARTS[name] : this._character.parts[name];
            const glide = flying && this._slow;
            const amplitude = glide ? angle * 0.65 : excited ? excitedAngle : angle;
            const protest = motion === 'jealous';
            const from = {rotation_angle_z: protest ? -amplitude * 0.35 : -amplitude};
            const to = {rotation_angle_z: amplitude};
            if (wing) {
                from.scale_x = flying ? 0.92 : 0.96;
                to.scale_x = flying ? 1.03 : 1.02;
            } else if (name === 'ahoge') {
                from.scale_y = excited ? 0.97 : 1;
                to.scale_y = excited ? 1.025 : 1;
            }
            const duration = motion === 'nod' ? 145 : excited ? excitedHalfCycle :
                glide ? halfCycle * 1.5 : halfCycle;
            this._loop(part, from, to, protest ? Math.round(duration * 0.75) : duration);
        }
    }

    _moveRig() {
        this._rig.remove_all_transitions();
        this._rig.translation_x = 0;
        if (this._mood === 'idle') {
            const {sway, inhale, lift, stretch} = this._character;
            this._loop(this._rig, {...REST, rotation_angle_z: -sway}, {
                scale_x: 1.01, scale_y: stretch, translation_y: -lift, rotation_angle_z: sway,
            }, inhale);
        } else if (this._mood === 'depleted') {
            // Expand from the bottom pivot so the sleeping pose stays grounded.
            this._loop(this._rig, REST, {
                ...REST, scale_x: 1.008, scale_y: 1.035,
            }, this._character.sleepInhale);
        } else if (this._mood === 'low') {
            this._loop(this._rig, {...REST, rotation_angle_z: -0.35}, {
                ...REST, scale_x: 1.007, scale_y: 1.018, translation_y: -1.2, rotation_angle_z: 0.35,
            }, Math.round(this._character.inhale * 0.68));
        } else {
            this._rig.ease({...FADE, ...REST});
        }
    }

    _resumeMood(animate = true) {
        this._clearMoodTimers();
        this._action = null;
        this._showBody(BODY_FRAMES[this._mood], animate);
        this._moveParts(this._mood, animate);
        if (this._walking && this._flies) {
            this._rig.remove_all_transitions();
            this._rig.ease({...FADE, ...REST, onComplete: () => this._moveRig()});
        } else {
            this._moveRig();
        }
        this._resetWalking();
        if (this._mood === 'idle' || this._mood === 'low')
            this._scheduleBlink(this._mood === 'low');
        if (this._mood === 'low') {
            this._scheduleFluster();
            this._scheduleShiver();
        }
    }

    _scheduleBlink(low) {
        this._after('blink', low ? randomDelay(2600, 5200) : randomDelay(2800, 5800), () => this._blink(low));
    }

    _blink(low) {
        if (this._timers.has('flusterEnd'))
            this._moveParts('low');
        this._showBody(low ? 'body_low_blink' : 'body_blink', false);
        this._scheduleBlink(low);
        this._after('blinkEnd', BLINK_DURATION, () => {
            if (this._timers.has('flusterEnd')) {
                this._showBody('body_low_fluster', false);
                this._moveParts('fluster');
            } else {
                this._showBody(low ? 'body_low' : 'body_idle', false);
                // Start a fluster reaction that became due while the eyes were closed.
                if (low && !this._walking && !this._timers.has('fluster'))
                    this._fluster();
            }
        });
    }

    _scheduleFluster() {
        this._after('fluster', randomDelay(7000, 13000), () => {
            if (!this._timers.has('blinkEnd'))
                this._fluster();
        });
    }

    _fluster() {
        this._showBody('body_low_fluster');
        this._moveParts('fluster');
        this._shiver();
        this._scheduleFluster();
        this._after('flusterEnd', randomDelay(1350, 1500), () => {
            if (!this._timers.has('blinkEnd')) {
                this._showBody('body_low');
                this._moveParts('low');
            }
        });
    }

    _scheduleShiver() {
        this._after('shiver', randomDelay(2900, 4800), () => {
            if (!this._timers.has('flusterEnd'))
                this._shiver();
            this._scheduleShiver();
        });
    }

    _shiver() {
        const {mode} = FADE;
        this._rig.ease({
            translation_x: -0.65, duration: 45, mode,
            onComplete: () => this._rig.ease({
                translation_x: 0.65, duration: 55, mode, autoReverse: true, repeatCount: 3,
                onComplete: () => this._rig.ease({translation_x: 0, duration: 65, mode}),
            }),
        });
    }

    _clearTimers() {
        for (const id of this._timers.values())
            GLib.Source.remove(id);
        this._timers.clear();
    }

    _clearMoodTimers() {
        for (const name of this._timers.keys()) {
            if (name !== 'nudge')
                this._cancelTimer(name);
        }
    }

    _cancelTimer(name) {
        if (this._timers.has(name)) {
            GLib.Source.remove(this._timers.get(name));
            this._timers.delete(name);
        }
    }

    _after(name, duration, callback) {
        this._cancelTimer(name);
        this._timers.set(name, GLib.timeout_add(GLib.PRIORITY_DEFAULT, duration, () => {
            this._timers.delete(name);
            callback();
            return GLib.SOURCE_REMOVE;
        }));
    }

    destroy() {
        this.setVisible(false);
        this.actor.destroy();
    }
}
