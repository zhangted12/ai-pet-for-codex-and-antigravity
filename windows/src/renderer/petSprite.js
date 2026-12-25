const BODY_FRAMES = {idle: 'body_idle', low: 'body_low', depleted: 'depleted', error: 'error'};
const FRAMES = [
    ...Object.values(BODY_FRAMES),
    'body_blink',
    'body_happy',
    'body_low_blink',
    'body_low_fluster',
    'body_drag',
    'body_jealous',
];
const WALK_FRAMES = ['walk_1', 'walk_2', 'walk_3', 'walk_4'];
const LOW_WALK_FRAMES = WALK_FRAMES.map(frame => `low_${frame}`);

const EASE_IN_OUT_SINE = 'cubic-bezier(0.37, 0, 0.63, 1)';
const EASE_OUT_QUAD = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)';
const FADE_MS = 180;
const WALK_FADE_MS = 150;
const BLINK_DURATION = 150;

const REST = {scaleX: 1, scaleY: 1, ty: 0, rot: 0};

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
        sway: 1,
        inhale: 1600,
        lift: 2.5,
        stretch: 1.025,
        inward: 1,
        parts: {
            wing_left: {angle: 8, halfCycle: 725, excitedAngle: 13, excitedHalfCycle: 235, wing: true},
            wing_right: {angle: -8, halfCycle: 725, excitedAngle: -13, excitedHalfCycle: 235, wing: true},
            tail: {angle: 7, halfCycle: 1050, excitedAngle: 12, excitedHalfCycle: 360},
            ahoge: {angle: 8, halfCycle: 900, excitedAngle: 13, excitedHalfCycle: 305},
        },
        quota: {
            idle: percent => percent === null
                ? '暂时查不到五小时额度。慢慢来，我陪你。'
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
        sway: 1.5,
        inhale: 1150,
        lift: 3,
        stretch: 1.035,
        inward: -1,
        parts: {
            tail: {angle: 12, halfCycle: 575, excitedAngle: 15, excitedHalfCycle: 245},
            ahoge: {angle: 9, halfCycle: 700, excitedAngle: 14, excitedHalfCycle: 290},
        },
        quota: {
            idle: percent => percent === null
                ? '暂时查不到五小时额度，来摸摸我的尾巴吧！'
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

function rigTransform({ty = 0, rot = 0, scaleX = 1, scaleY = 1}) {
    return `translate3d(0px, ${ty}px, 0px) rotate(${rot}deg) scale(${scaleX}, ${scaleY})`;
}

function partTransform({rot = 0, scaleX = 1, scaleY = 1}) {
    return `rotate(${rot}deg) scale(${scaleX}, ${scaleY})`;
}

function currentTransform(el, fallback) {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const computed = window.getComputedStyle(el).transform;
        if (computed && computed !== 'none')
            return computed;
    }
    return el.style.transform || fallback;
}

function currentOpacity(el) {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        const value = Number.parseFloat(window.getComputedStyle(el).opacity);
        if (Number.isFinite(value))
            return value;
    }
    const inline = Number.parseFloat(el.style.opacity);
    return Number.isFinite(inline) ? inline : 0;
}

export class PetSprite {
    constructor(id, {size = 104, joints, assetBase = `app://local/assets/${id}`} = {}) {
        const character = CHARACTERS[id];
        if (!character)
            throw new Error(`Unknown pet character: ${id}`);

        this.id = id;
        this._character = character;
        this._flies = id === 'codex';
        this._size = size;
        this._assetBase = assetBase.replace(/\/+$/, '');
        this._x = 0;
        this._y = 0;
        this._tx = 0;
        this._ty = 0;

        const frames = this._flies ? FRAMES : [...FRAMES, ...WALK_FRAMES, ...LOW_WALK_FRAMES];
        const idleParts = Object.keys(this._character.parts);
        const parts = [...idleParts, ...idleParts.map(name => `low_${name}`)];

        this._urls = Object.fromEntries([...frames, ...parts].map(frame => [frame, `${this._assetBase}/${frame}.png`]));
        this._preloaded = [];
        if (typeof Image === 'function') {
            for (const url of Object.values(this._urls)) {
                const img = new Image();
                img.src = url;
                this._preloaded.push(img);
            }
        }

        // Root element stays stationary in layout; position/passing translation moves it cleanly.
        this.element = document.createElement('div');
        this.element.className = `ai-pet-sprite ai-pet-sprite-${id}`;
        this.element.tabIndex = 0;
        this.element.setAttribute('role', 'button');
        this.element.dataset.petId = id;
        this.element.style.width = `${size}px`;
        this.element.style.height = `${size}px`;

        // Separate shiver wrapper so horizontal micro-shiver never cancels breathing loops.
        this._shiverEl = document.createElement('div');
        this._shiverEl.className = 'ai-pet-rig';
        this._shiverEl.style.transformOrigin = '50% 100%';

        this._rig = document.createElement('div');
        this._rig.className = 'ai-pet-rig';
        this._rig.style.transformOrigin = '50% 100%';

        // Separate nudge wrapper so horizontal nudge never fights facing flip.
        this._nudgeEl = document.createElement('div');
        this._nudgeEl.className = 'ai-pet-flip';
        this._nudgeEl.style.transformOrigin = '50% 50%';

        this._flip = document.createElement('div');
        this._flip.className = 'ai-pet-flip';
        this._flip.style.transformOrigin = '50% 50%';
        this._flipScaleX = 1;

        this.element.appendChild(this._shiverEl);
        this._shiverEl.appendChild(this._rig);
        this._rig.appendChild(this._nudgeEl);
        this._nudgeEl.appendChild(this._flip);

        const makeLayer = (frame, opacity, zIndex) => {
            const img = document.createElement('img');
            img.className = 'ai-pet-layer';
            img.src = this._urls[frame];
            img.alt = '';
            img.draggable = false;
            img.decoding = 'async';
            img.style.opacity = String(opacity);
            img.style.zIndex = String(zIndex);
            return img;
        };

        this._bodyBase = {el: makeLayer('error', 1, 3), frame: 'error', scaleX: 1, opacity: 1};
        this._bodyOverlay = {el: makeLayer('body_idle', 0, 2), frame: 'body_idle', scaleX: 1, opacity: 0};
        this._bodyBase.el.style.transformOrigin = '50% 50%';
        this._bodyOverlay.el.style.transformOrigin = '50% 50%';

        this._parts = new Map();
        for (const name of parts) {
            const joint = joints?.[name];
            if (!joint || ![joint.pivotX, joint.pivotY].every(
                value => Number.isFinite(value) && value >= 0 && value <= 1))
                throw new Error(`Invalid rig pivot for ${id}/${name}`);
            const isFrontAhoge = name === 'ahoge';
            const el = makeLayer(name, 0, isFrontAhoge ? 4 : 1);
            el.style.transformOrigin = `${joint.pivotX * 100}% ${joint.pivotY * 100}%`;
            this._parts.set(name, el);
            if (!isFrontAhoge)
                this._flip.appendChild(el);
        }

        this._flip.appendChild(this._bodyBase.el);
        this._flip.appendChild(this._bodyOverlay.el);
        this._flip.appendChild(this._parts.get('ahoge'));

        this._timers = new Map();
        this._anims = new Map();
        this._animGen = new Map();
        this._action = null;
        this._resetWalking();
        this._direction = -1;
        this._mood = 'error';
        this._visible = true;
        this._line = 0;
        this._stride = 0;

        this._applyTransform();
    }

    get mood() {
        return this._mood;
    }

    get size() {
        return this._size;
    }

    getSize() {
        return this._size;
    }

    get visible() {
        return this._visible;
    }

    getPosition() {
        return {x: this._x, y: this._y};
    }

    setPosition(x, y) {
        this._x = x;
        this._y = y;
        this._applyTransform();
    }

    getTranslation() {
        return {x: this._tx, y: this._ty};
    }

    setTranslation(tx, ty) {
        this._tx = tx;
        this._ty = ty;
        this._applyTransform();
    }

    _applyTransform() {
        const px = this._x + this._tx;
        const py = this._y + this._ty;
        this.element.style.transform = `translate3d(${px}px, ${py}px, 0px)`;
    }

    setSize(size) {
        this._size = size;
        this.element.style.width = `${size}px`;
        this.element.style.height = `${size}px`;
    }

    setFacing(direction) {
        if (!direction || direction === this._direction)
            return;
        this._direction = direction;
        if (!this._walking)
            return;
        if (this._flies)
            this._tilt();
        else if (!this._passing)
            this._setFlipScale(-direction);
    }

    setWalking(active, facing = 0, lowSpeed = false) {
        const slow = typeof facing === 'boolean' ? facing : Boolean(lowSpeed);
        const dir = typeof facing === 'number' ? facing : 0;

        if (!active) {
            if (this._walking)
                this._resumeMood();
            return;
        }
        if (!this._visible || this._mood === 'depleted' || this._action)
            return;

        if (dir && dir !== this._direction)
            this._direction = dir;

        if (this._walking && this._slow === slow) {
            if (this._flies)
                this._tilt();
            else if (!this._passing)
                this._setFlipScale(-this._direction);
            return;
        }

        const starting = !this._walking;
        this._walking = true;
        this._slow = slow;
        if (this._flies)
            this._fly();
        else if (starting)
            this._startStride();
        else if (!this._passing)
            this._setFlipScale(-this._direction);
    }

    _resetWalking() {
        this._walking = false;
        this._passing = false;
        this._slow = false;
    }

    _setFlipScale(scaleX) {
        this._flipScaleX = scaleX;
        this._flip.style.transform = `scaleX(${scaleX})`;
    }

    _tilt() {
        this._bob();
    }

    _flightAltitude() {
        return this._passing ? -16 : this._slow ? -5 : -9;
    }

    _fly() {
        this._clearMoodTimers();
        this._cancelAnim('rig');
        const low = this._mood === 'low';
        this._showBody(low ? 'body_low' : 'body_idle');
        this._moveParts('flight');
        this._scheduleBlink(low);
        this._bob();
    }

    _bob() {
        const height = this._flightAltitude();
        const rot = this._direction * (this._slow ? 3.5 : 5.5);
        this._loopTransform(
            'rig',
            this._rig,
            rigTransform({ty: height - 2.5, rot}),
            rigTransform({ty: height + 2.5, rot}),
            this._slow ? 880 : 680,
        );
    }

    setPassing(active) {
        if (!this._walking || this._passing === active)
            return;
        this._passing = active;
        if (this._flies) {
            this._bob();
        } else if (active) {
            this._cancelTimer('stride');
            this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE);
            this._showBody('body_drag', false);
            this._moveParts('drag');
        } else {
            this._startStride();
        }
    }

    _startStride() {
        this._clearMoodTimers();
        this._cancelAnim('rig');
        this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE);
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
        this._easeTransform(
            'rig',
            this._rig,
            rigTransform({ty: this._stride % 2 ? lift : 0}),
            Math.round(interval * 0.55),
            EASE_IN_OUT_SINE,
        );
        this._stride = (this._stride + 1) % frames.length;
        this._after('stride', interval, () => this._step());
    }

    setMood(mood) {
        if (this._mood === mood)
            return;
        this._mood = mood;
        if (this._walking) {
            if (mood === 'depleted') {
                this.setWalking(false);
            } else {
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
        this.element.classList.toggle('is-hidden', !visible);
        if (visible) {
            this._resumeMood(false);
            return;
        }

        this._clearTimers();
        this._action = null;
        this._resetWalking();
        this.element.classList.remove('is-dragging');
        this._cancelAllAnims();
        this._setFlipScale(1);
        this._nudgeEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this._shiverEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this._rig.style.transform = rigTransform(REST);
        for (const part of this._parts.values())
            part.style.transform = partTransform({});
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
        this.element.classList.toggle('is-dragging', Boolean(active));
        if (active)
            this._startAction('drag', 'body_drag');
        else if (this._action === 'drag')
            this._resumeMood();
    }

    setDragTilt(degrees) {
        if (this._action === 'drag')
            this._easeTransform('rig', this._rig, rigTransform({rot: degrees}), 75, EASE_OUT_QUAD);
    }

    setReaction(kind, durationMs, inward = this._character.inward) {
        if (!this._visible)
            return;
        const motion = kind === 'celebrate' ? 'happy' : kind;
        const frame = motion === 'nod' ? BODY_FRAMES[this._mood] : `body_${motion}`;
        this._startAction(motion, frame);
        if (motion === 'happy') {
            this._hop({
                squash: [1.09, 0.90],
                stretch: [0.96, 1.08],
                lift: -8,
                riseTime: 155,
                settleTime: 255,
            });
        } else if (motion === 'jealous') {
            this._easeTransform(
                'rig',
                this._rig,
                rigTransform({rot: -2 * this._character.inward}),
                FADE_MS,
                EASE_IN_OUT_SINE,
            );
            this._shiver();
        } else {
            const dir = inward || this._character.inward;
            const angles = [3, 6, 2, 6, 0];
            const next = index => {
                if (index >= angles.length || this._action !== motion)
                    return;
                this._easeTransform(
                    'rig',
                    this._rig,
                    rigTransform({
                        rot: angles[index] * dir,
                        ty: index === 1 || index === 3 ? 2 : 0,
                    }),
                    145,
                    EASE_IN_OUT_SINE,
                    () => next(index + 1),
                );
            };
            next(0);
        }
        this._after('reaction', durationMs, () => this._resumeMood());
    }

    nudge(dx, durationMs) {
        if (!this._visible)
            return;
        this._cancelTimer('nudge');
        const travel = Math.min(220, Math.floor(durationMs / 2));
        this._easeTransform(
            'nudge',
            this._nudgeEl,
            `translate3d(${dx}px, 0px, 0px)`,
            travel,
            EASE_IN_OUT_SINE,
        );
        this._after('nudge', Math.max(0, durationMs - travel), () => {
            this._easeTransform(
                'nudge',
                this._nudgeEl,
                'translate3d(0px, 0px, 0px)',
                travel,
                EASE_IN_OUT_SINE,
            );
        });
    }

    clearAction() {
        this._cancelTimer('nudge');
        this._cancelAnim('nudge');
        this._nudgeEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this.element.classList.remove('is-dragging');
        if (this._action)
            this._resumeMood();
    }

    land() {
        if (!this._visible)
            return;
        this._startAction('land', BODY_FRAMES[this._mood]);
        this._hop({
            squash: [1.06, 0.94],
            stretch: [0.99, 1.025],
            lift: -3,
            riseTime: 120,
            settleTime: 150,
        });
        this._after('reaction', 355, () => this._resumeMood());
    }

    _startAction(motion, frame) {
        this._clearMoodTimers();
        this._resetWalking();
        this._action = motion;
        this._cancelAnim('rig');
        this._cancelAnim('shiver');
        this._shiverEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this._rig.style.transform = rigTransform(REST);
        this._showBody(frame, motion !== 'drag');
        this._moveParts(motion === 'land' ? this._mood : motion);
    }

    _hop({squash, stretch, lift, riseTime, settleTime}) {
        this._easeTransform(
            'rig',
            this._rig,
            rigTransform({scaleX: squash[0], scaleY: squash[1]}),
            85,
            EASE_OUT_QUAD,
            () => this._easeTransform(
                'rig',
                this._rig,
                rigTransform({scaleX: stretch[0], scaleY: stretch[1], ty: lift}),
                riseTime,
                EASE_OUT_QUAD,
                () => this._easeTransform(
                    'rig',
                    this._rig,
                    rigTransform(REST),
                    settleTime,
                    EASE_IN_OUT_SINE,
                ),
            ),
        );
    }

    get _bodyFadeMs() {
        return this._walking && !this._flies ? WALK_FADE_MS : FADE_MS;
    }

    _showBody(frame, animate = true, facing = 1) {
        const url = this._urls[frame];
        if (!url)
            return;
        const current = this._bodyBase;
        const other = this._bodyOverlay;
        const previous = this._flipScaleX;
        this._setFlipScale(facing);

        if (animate && current.frame === frame)
            return;

        this._cancelAnim('bodyBase');
        this._cancelAnim('bodyOverlay');

        if (!animate) {
            current.scaleX = 1;
            current.frame = frame;
            current.opacity = 1;
            current.el.src = url;
            current.el.style.transform = 'scaleX(1)';
            current.el.style.opacity = '1';
            current.el.style.zIndex = '3';
            other.opacity = 0;
            other.el.style.opacity = '0';
            other.el.style.zIndex = '2';
            return;
        }

        const currentOp = currentOpacity(current.el);
        const otherOp = currentOpacity(other.el);
        const useOther = other.frame === frame || currentOp >= otherOp;
        const [incoming, outgoing] = useOther ? [other, current] : [current, other];

        if (incoming.frame !== frame) {
            incoming.opacity = 0;
            incoming.el.style.opacity = '0';
            incoming.frame = frame;
            incoming.el.src = url;
        }

        outgoing.scaleX *= previous * facing;
        outgoing.el.style.transform = `scaleX(${outgoing.scaleX})`;
        incoming.scaleX = 1;
        incoming.el.style.transform = 'scaleX(1)';
        incoming.el.style.zIndex = '3';
        outgoing.el.style.zIndex = '2';

        this._bodyBase = incoming;
        this._bodyOverlay = outgoing;

        const duration = this._bodyFadeMs;
        this._easeOpacity('bodyOverlay', outgoing.el, 0, duration, () => {
            outgoing.opacity = 0;
        });
        this._easeOpacity('bodyBase', incoming.el, 1, duration, () => {
            incoming.opacity = 1;
        });
    }

    _moveParts(motion, animate = true) {
        const excited = ['happy', 'drag', 'jealous'].includes(motion);
        const flustered = motion === 'fluster';
        const flying = motion === 'flight';
        const mood = flying || motion === 'nod' ? this._mood : motion;
        const low = mood === 'low' || flustered;
        const fadeMs = motion === 'low' ? this._bodyFadeMs : FADE_MS;

        for (const [frame, part] of this._parts) {
            const opKey = `partOp:${frame}`;
            const trKey = `partTr:${frame}`;
            this._cancelAnim(opKey);
            this._cancelAnim(trKey);

            const lowPart = frame.startsWith('low_');
            const active = lowPart ? low : excited || mood === 'idle' || (flying && !low);
            const opacity = active ? 1 : 0;

            if (animate)
                this._easeOpacity(opKey, part, opacity, fadeMs);
            else
                part.style.opacity = String(opacity);

            if (!active)
                continue;

            const name = lowPart ? frame.slice(4) : frame;
            if (lowPart && !flying) {
                const {angle, halfCycle} = LOW_PARTS[name];
                const amplitude = flustered ? angle * 1.35 : angle;
                this._loopTransform(
                    trKey,
                    part,
                    partTransform({rot: -amplitude, scaleX: 1}),
                    partTransform({rot: amplitude, scaleX: 1}),
                    flustered ? Math.round(halfCycle * 0.58) : halfCycle,
                );
                continue;
            }

            const {angle, halfCycle, excitedAngle, excitedHalfCycle, wing} =
                flying ? FLIGHT_PARTS[name] : this._character.parts[name];
            const glide = flying && this._slow;
            const amplitude = glide ? angle * 0.65 : excited ? excitedAngle : angle;
            const protest = motion === 'jealous';
            const from = {rot: protest ? -amplitude * 0.35 : -amplitude};
            const to = {rot: amplitude};
            if (wing) {
                from.scaleX = flying ? 0.92 : 0.96;
                to.scaleX = flying ? 1.03 : 1.02;
            } else if (name === 'ahoge') {
                from.scaleY = excited ? 0.97 : 1;
                to.scaleY = excited ? 1.025 : 1;
            }
            const duration = motion === 'nod'
                ? 145
                : excited
                    ? excitedHalfCycle
                    : glide
                        ? Math.round(halfCycle * 1.5)
                        : halfCycle;
            this._loopTransform(
                trKey,
                part,
                partTransform(from),
                partTransform(to),
                protest ? Math.round(duration * 0.75) : duration,
            );
        }
    }

    _moveRig() {
        this._cancelAnim('rig');
        this._cancelAnim('shiver');
        this._shiverEl.style.transform = 'translate3d(0px, 0px, 0px)';

        if (this._mood === 'idle') {
            const {sway, inhale, lift, stretch} = this._character;
            this._loopTransform(
                'rig',
                this._rig,
                rigTransform({...REST, rot: -sway}),
                rigTransform({scaleX: 1.01, scaleY: stretch, ty: -lift, rot: sway}),
                inhale,
            );
        } else if (this._mood === 'depleted') {
            this._loopTransform(
                'rig',
                this._rig,
                rigTransform(REST),
                rigTransform({...REST, scaleX: 1.008, scaleY: 1.035}),
                this._character.sleepInhale,
            );
        } else if (this._mood === 'low') {
            this._loopTransform(
                'rig',
                this._rig,
                rigTransform({...REST, rot: -0.35}),
                rigTransform({scaleX: 1.007, scaleY: 1.018, ty: -1.2, rot: 0.35}),
                Math.round(this._character.inhale * 0.68),
            );
        } else {
            this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE);
        }
    }

    _resumeMood(animate = true) {
        this._clearMoodTimers();
        const wasFlying = this._walking && this._flies;
        this._action = null;
        this.element.classList.remove('is-dragging');
        this._showBody(BODY_FRAMES[this._mood], animate);
        this._moveParts(this._mood, animate);
        this._resetWalking();

        if (wasFlying) {
            this._easeTransform('rig', this._rig, rigTransform(REST), FADE_MS, EASE_IN_OUT_SINE, () => {
                if (!this._action && !this._walking && this._visible)
                    this._moveRig();
            });
        } else {
            this._moveRig();
        }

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
        const left = 'translate3d(-0.65px, 0px, 0px)';
        const right = 'translate3d(0.65px, 0px, 0px)';
        const center = 'translate3d(0px, 0px, 0px)';
        this._easeTransform('shiver', this._shiverEl, left, 45, EASE_IN_OUT_SINE, () => {
            this._runAnim(
                'shiver',
                this._shiverEl,
                [{transform: left}, {transform: right}],
                {duration: 55, easing: EASE_IN_OUT_SINE, direction: 'alternate', iterations: 4, fill: 'forwards'},
                () => this._easeTransform('shiver', this._shiverEl, center, 65, EASE_IN_OUT_SINE),
            );
        });
    }

    _easeTransform(key, el, toTransform, duration, easing, onComplete = null) {
        const fromTransform = currentTransform(el, toTransform);
        this._runAnim(
            key,
            el,
            [{transform: fromTransform}, {transform: toTransform}],
            {duration, easing, fill: 'forwards'},
            () => {
                el.style.transform = toTransform;
                onComplete?.();
            },
        );
    }

    _loopTransform(key, el, fromTransform, toTransform, duration) {
        this._easeTransform(key, el, fromTransform, FADE_MS, EASE_IN_OUT_SINE, () => {
            this._runAnim(
                key,
                el,
                [{transform: fromTransform}, {transform: toTransform}],
                {duration, easing: EASE_IN_OUT_SINE, direction: 'alternate', iterations: Infinity},
            );
        });
    }

    _easeOpacity(key, el, toOpacity, duration, onComplete = null) {
        const fromOpacity = currentOpacity(el);
        this._runAnim(
            key,
            el,
            [{opacity: fromOpacity}, {opacity: toOpacity}],
            {duration, easing: EASE_IN_OUT_SINE, fill: 'forwards'},
            () => {
                el.style.opacity = String(toOpacity);
                onComplete?.();
            },
        );
    }

    _runAnim(key, el, keyframes, options, onComplete = null) {
        this._cancelAnim(key);
        const gen = (this._animGen.get(key) ?? 0) + 1;
        this._animGen.set(key, gen);

        if (typeof el.animate !== 'function') {
            const last = keyframes[keyframes.length - 1];
            if (last?.transform !== undefined)
                el.style.transform = last.transform;
            if (last?.opacity !== undefined)
                el.style.opacity = String(last.opacity);
            if (onComplete && options.iterations !== Infinity)
                onComplete();
            return;
        }

        const anim = el.animate(keyframes, options);
        this._anims.set(key, anim);
        if (options.iterations !== Infinity) {
            anim.onfinish = () => {
                if (this._animGen.get(key) !== gen)
                    return;
                this._anims.delete(key);
                const last = keyframes[keyframes.length - 1];
                if (last?.transform !== undefined)
                    el.style.transform = last.transform;
                if (last?.opacity !== undefined)
                    el.style.opacity = String(last.opacity);
                anim.cancel();
                onComplete?.();
            };
        }
    }

    _cancelAnim(key) {
        this._animGen.set(key, (this._animGen.get(key) ?? 0) + 1);
        const anim = this._anims.get(key);
        if (anim) {
            anim.onfinish = null;
            anim.cancel();
            this._anims.delete(key);
        }
    }

    _cancelAllAnims() {
        for (const key of [...this._anims.keys()])
            this._cancelAnim(key);
    }

    _clearTimers() {
        for (const id of this._timers.values())
            clearTimeout(id);
        this._timers.clear();
    }

    _clearMoodTimers() {
        for (const name of [...this._timers.keys()]) {
            if (name !== 'nudge')
                this._cancelTimer(name);
        }
    }

    _cancelTimer(name) {
        if (this._timers.has(name)) {
            clearTimeout(this._timers.get(name));
            this._timers.delete(name);
        }
    }

    _after(name, duration, callback) {
        this._cancelTimer(name);
        this._timers.set(name, setTimeout(() => {
            this._timers.delete(name);
            callback();
        }, duration));
    }

    destroy() {
        this.setVisible(false);
        this.element.remove();
        this._preloaded.length = 0;
    }
}
