export const MARGIN = 10;
export const DEFAULT_ACTIVITY_ZONE = 'bottom-bar';
export const ACTIVITY_ZONES = Object.freeze([
    'bottom-bar',
    'bottom-right',
    'bottom-left',
    'bottom-half',
    'full',
]);

const BOTTOM_DISTANCE = 48;
const GRACE_MS = 2500;
const FRAME_MS = 16;
const MIN_OUTING = 50;
const SOLO_HOME_RADIUS = 320;

export function computeActivityZoneBounds(area, size, zone = 'full', petCount = 1) {
    if (!area)
        return null;
    const fullLeft = area.x + MARGIN;
    const fullRight = area.x + area.width - size - MARGIN;
    const fullTop = area.y + MARGIN;
    const fullBottom = area.y + area.height - size - MARGIN;
    const minSpan = petCount > 1 ? size + 40 : 40;
    if (fullRight < fullLeft || fullBottom < fullTop)
        return null;

    const resolvedZone = ACTIVITY_ZONES.includes(zone) ? zone : 'full';
    if (resolvedZone === 'bottom-bar') {
        return { left: fullLeft, right: fullRight, top: fullBottom, bottom: fullBottom, lockBottom: true };
    }
    if (resolvedZone === 'bottom-right') {
        const desiredLeft = area.x + Math.round(area.width * 0.65);
        const left = clamp(Math.min(desiredLeft, fullRight - minSpan), fullLeft, fullRight);
        return { left, right: fullRight, top: fullBottom, bottom: fullBottom, lockBottom: true };
    }
    if (resolvedZone === 'bottom-left') {
        const desiredRight = area.x + Math.round(area.width * 0.35) - size;
        const right = clamp(Math.max(desiredRight, fullLeft + minSpan), fullLeft, fullRight);
        return { left: fullLeft, right, top: fullBottom, bottom: fullBottom, lockBottom: true };
    }
    if (resolvedZone === 'bottom-half') {
        const halfTop = clamp(area.y + Math.round(area.height * 0.58), fullTop, fullBottom);
        return { left: fullLeft, right: fullRight, top: halfTop, bottom: fullBottom, lockBottom: false };
    }
    return { left: fullLeft, right: fullRight, top: fullTop, bottom: fullBottom, lockBottom: false };
}

const BASE_SPEEDS = Object.freeze({
    codex: 42,
    antigravity: 46,
    claude: 44,
    cursor: 40,
    copilot: 48,
});

function defaultNow() {
    return performance.now();
}

function clamp(x, min, max) {
    return Math.max(min, Math.min(max, x));
}

function canUseRaf() {
    return typeof globalThis.requestAnimationFrame === 'function' &&
        typeof globalThis.cancelAnimationFrame === 'function';
}

export class PetWalker {
    constructor(sprites, onMeet = () => {}, options = {}) {
        this._pets = (sprites ?? []).map(sprite => ({sprite, moving: false, blocked: true}));
        this._onMeet = onMeet;
        this._now = options.now ?? defaultNow;
        this._useRaf = options.useRaf !== false && canUseRaf();
        this._timer = null;
        this._rafId = null;
        this._bounds = null;
        this._lastArea = null;
        this._zone = options.zone ?? 'full';
        this._size = 104;
        this._skipPass = false;
        this.atBottom = false;
    }

    setZone(zone) {
        const next = ACTIVITY_ZONES.includes(zone) ? zone : 'full';
        this._zone = next;
    }

    setSprites(sprites, area = null, anchorX = null, size = null, options = null) {
        this.pause();
        this._pets = (sprites ?? []).map(sprite => ({sprite, moving: false, blocked: true}));
        this._skipPass = false;
        const targetArea = area ?? this._lastArea;
        const targetSize = size ?? this._size;
        if (targetArea && this._pets.length) {
            const resolvedAnchor = anchorX ?? this._pets[0].sprite.getPosition().x;
            this.setArea(targetArea, resolvedAnchor, targetSize, options ?? { zone: this._zone });
        } else {
            this._bounds = null;
        }
    }

    setArea(area, anchorX, size, options = null) {
        this.pause();
        this._bounds = null;
        this._lastArea = area ? {...area} : null;
        if (options && typeof options.zone === 'string') {
            this._zone = ACTIVITY_ZONES.includes(options.zone) ? options.zone : 'full';
        }
        if (!area || !this._pets.length)
            return;
        const computed = computeActivityZoneBounds(area, size, this._zone, this._pets.length);
        if (!computed)
            return;
        const { left, right, top, bottom, lockBottom } = computed;
        const minSpan = this._pets.length > 1 ? size : 0;
        if (right <= left + minSpan || bottom < top)
            return;
        this.atBottom = lockBottom || this._pets.every(
            pet => area.y + area.height - (pet.sprite.getPosition().y + size) <= BOTTOM_DISTANCE,
        );
        this._bounds = {left, right, top, bottom};
        this._size = size;
        for (const pet of this._pets) {
            const pos = pet.sprite.getPosition();
            pet.x = clamp(pet === this._pets[0] ? anchorX : pos.x, left, right);
            pet.y = this.atBottom ? bottom : clamp(pos.y, top, bottom);
            pet.homeX = pet.x;
            pet.homeY = pet.y;
            pet.sprite.setPosition(pet.x, pet.y);
        }
        if (this._pets.length >= 3)
            this._separateOverlaps();
        this._skipPass = false;
        this._depart(this._now());
    }

    _separateOverlaps() {
        const {left, right} = this._bounds;
        const size = this._size;
        const placed = [];
        // Place sleeping pets first so they remain stationary whenever possible.
        const order = [...this._pets].sort((a, b) => {
            const aSleep = a.sprite.mood === 'depleted' ? 0 : 1;
            const bSleep = b.sprite.mood === 'depleted' ? 0 : 1;
            return aSleep - bSleep;
        });

        for (const pet of order) {
            const collides = x => placed.some(
                other => Math.abs(x - other.x) < size && Math.abs(pet.y - other.y) < size,
            );
            if (!collides(pet.x)) {
                placed.push(pet);
                continue;
            }
            let chosen = null;
            const maxSteps = Math.ceil((right - left) / Math.max(1, size)) + 2;
            for (let step = 1; step <= maxSteps; step += 1) {
                for (const dir of [1, -1]) {
                    const candidate = clamp(pet.x + dir * step * size, left, right);
                    if (!collides(candidate)) {
                        chosen = candidate;
                        break;
                    }
                }
                if (chosen !== null)
                    break;
            }
            if (chosen === null) {
                // Narrow screen fallback: distribute evenly across [left, right].
                const idx = this._pets.indexOf(pet);
                const span = Math.max(0, right - left);
                chosen = Math.round(left + (span * idx) / Math.max(1, this._pets.length - 1));
            }
            pet.x = chosen;
            pet.homeX = chosen;
            pet.sprite.setPosition(pet.x, pet.y);
            placed.push(pet);
        }
    }

    _depart(time) {
        if (this._pets.length === 1) {
            const pet = this._pets[0];
            pet.sleep = pet.sprite.mood === 'depleted';
            if (pet.sleep)
                return;
            pet.returning = false;
            pet.ready = time + GRACE_MS + Math.random() * 1500;
            this._targetSolo(pet);
            return;
        }

        if (this._pets.length >= 3) {
            this._departMulti(time);
            return;
        }

        const [a, b] = this._pets;
        const {left, right} = this._bounds;
        const size = this._size;
        for (const pet of this._pets)
            pet.sleep = pet.sprite.mood === 'depleted';

        // Resizing, clamping or a quota change during a crossing can leave the pair overlapping.
        if (Math.abs(a.x - b.x) < size && Math.abs(a.y - b.y) < size) {
            const [fixed, free] = b.sleep || (!a.sleep && b.blocked && !a.blocked) ? [b, a] : [a, b];
            free.x = this._beside(fixed, free.x);
            free.sprite.setPosition(free.x, free.y);
        }
        for (const pet of this._pets) {
            if (pet.sleep)
                continue;
            pet.returning = false;
            pet.ready = time + GRACE_MS + Math.random() * 1500;
            this._target(pet, pet === a ? b : a);
        }
        this._skipPass = false;
        if (this.atBottom || a.sleep || b.sleep)
            return;

        // Keep rest points distinct even if both random targets land together.
        if (Math.abs(a.targetX - b.targetX) < size && Math.abs(a.targetY - b.targetY) < size)
            b.targetX = a.targetX < (left + right) / 2 ? right : left;

        // Avoid launching through each other when the chosen paths cross.
        if (a.y === b.y && (a.x - b.x) * (a.targetX - b.targetX) < 0) {
            [a.targetX, b.targetX] = [b.targetX, a.targetX];
            [a.targetY, b.targetY] = [b.targetY, a.targetY];
        }

        // Both return to fixed slots, so neither has to chase a moving target.
        const [first, second] = a.targetX <= b.targetX ? [a, b] : [b, a];
        first.meetX = clamp(Math.round((a.targetX + b.targetX - size) / 2), left, right - size);
        second.meetX = first.meetX + size;
        first.meetY = second.meetY = Math.round((a.targetY + b.targetY) / 2);
    }

    _departMulti(time) {
        for (const pet of this._pets)
            pet.sleep = pet.sprite.mood === 'depleted';
        this._separateOverlaps();
        for (const pet of this._pets) {
            pet.partner = null;
            if (pet.sleep)
                continue;
            pet.returning = false;
            pet.ready = time + GRACE_MS + Math.random() * 2000;
            this._targetMulti(pet);
        }
        this._skipPass = false;
    }

    _targetMulti(pet) {
        const {left, right, top, bottom} = this._bounds;
        const size = this._size;
        const peers = this._pets.filter(p => p !== pet && p.sprite.visible !== false);

        if (this.atBottom) {
            const roomLeft = pet.x - left;
            const roomRight = right - pet.x;
            let direction;
            if (roomLeft < MIN_OUTING)
                direction = 1;
            else if (roomRight < MIN_OUTING)
                direction = -1;
            else
                direction = Math.random() < 0.5 ? -1 : 1;

            let bestX = Math.round(clamp(pet.x + direction * this._speed(pet) * (8 + Math.random() * 8), left, right));
            for (let attempt = 0; attempt < 6; attempt += 1) {
                const candidate = attempt === 0
                    ? bestX
                    : Math.round(left + Math.random() * (right - left));
                const clear = peers.every(other => {
                    const ox = other.sleep ? other.x : (other.targetX ?? other.x);
                    return Math.abs(candidate - ox) >= size;
                });
                if (clear && Math.abs(candidate - pet.x) >= MIN_OUTING) {
                    bestX = candidate;
                    break;
                }
            }
            if (Math.abs(bestX - pet.x) < MIN_OUTING)
                bestX = roomRight >= roomLeft ? right : left;
            pet.targetX = bestX;
            pet.targetY = bottom;
            return;
        }

        let x = Math.round(left + Math.random() * (right - left));
        let y = Math.round(top + Math.random() * (bottom - top));
        for (let attempt = 0; attempt < 6; attempt += 1) {
            const cx = Math.round(left + Math.random() * (right - left));
            const cy = Math.round(top + Math.random() * (bottom - top));
            const farEnough = Math.hypot(cx - pet.x, cy - pet.y) >= size;
            const clear = peers.every(other => {
                const ox = other.sleep ? other.x : (other.targetX ?? other.x);
                const oy = other.sleep ? other.y : (other.targetY ?? other.y);
                return Math.abs(cx - ox) >= size || Math.abs(cy - oy) >= size;
            });
            if (farEnough && clear) {
                x = cx;
                y = cy;
                break;
            }
        }
        if (Math.hypot(x - pet.x, y - pet.y) < size) {
            x = pet.x < (left + right) / 2 ? right : left;
            y = pet.y < (top + bottom) / 2 ? bottom : top;
        }
        pet.targetX = x;
        pet.targetY = y;
    }

    _pickPartner(pet) {
        const candidates = this._pets.filter(other =>
            other !== pet && other.sprite.visible !== false && (!other.blocked || other.sleep),
        );
        if (!candidates.length)
            return null;
        return candidates[Math.floor(Math.random() * candidates.length)];
    }

    _nearestSleeper(pet) {
        let best = null;
        let bestDist = Infinity;
        for (const other of this._pets) {
            if (other === pet || !other.sleep || other.sprite.visible === false)
                continue;
            const d = Math.hypot(other.x - pet.x, other.y - pet.y);
            if (d < bestDist) {
                bestDist = d;
                best = other;
            }
        }
        return best;
    }

    _targetSolo(pet) {
        const {left, right, top, bottom} = this._bounds;
        const size = this._size;
        if (this.atBottom) {
            const roomLeft = pet.x - left;
            const roomRight = right - pet.x;
            let direction;
            if (roomLeft < MIN_OUTING)
                direction = 1;
            else if (roomRight < MIN_OUTING)
                direction = -1;
            else
                direction = Math.random() < 0.5 ? -1 : 1;
            const distance = this._speed(pet) * (10 + Math.random() * 8);
            pet.targetX = Math.round(clamp(pet.x + direction * distance, left, right));
            if (Math.abs(pet.targetX - pet.x) < MIN_OUTING)
                pet.targetX = roomRight >= roomLeft ? right : left;
            pet.targetY = bottom;
            return;
        }

        const clampToRadius = (px, py) => {
            const dx = px - pet.homeX;
            const dy = py - pet.homeY;
            const dist = Math.hypot(dx, dy);
            if (dist > SOLO_HOME_RADIUS) {
                const scale = SOLO_HOME_RADIUS / dist;
                return [
                    Math.round(clamp(pet.homeX + dx * scale, left, right)),
                    Math.round(clamp(pet.homeY + dy * scale, top, bottom)),
                ];
            }
            return [Math.round(clamp(px, left, right)), Math.round(clamp(py, top, bottom))];
        };

        const minX = Math.max(left, pet.homeX - SOLO_HOME_RADIUS);
        const maxX = Math.min(right, pet.homeX + SOLO_HOME_RADIUS);
        const minY = Math.max(top, pet.homeY - SOLO_HOME_RADIUS);
        const maxY = Math.min(bottom, pet.homeY + SOLO_HOME_RADIUS);
        let [x, y] = clampToRadius(
            minX + Math.random() * (maxX - minX),
            minY + Math.random() * (maxY - minY),
        );
        if (Math.hypot(x - pet.x, y - pet.y) < Math.min(size, MIN_OUTING)) {
            [x, y] = clampToRadius(
                Math.abs(maxX - pet.x) >= Math.abs(pet.x - minX) ? maxX : minX,
                Math.abs(maxY - pet.y) >= Math.abs(pet.y - minY) ? maxY : minY,
            );
        }
        pet.targetX = x;
        pet.targetY = y;
    }

    _target(pet, other) {
        const {left, right, top, bottom} = this._bounds;
        const size = this._size;
        const side = pet.x < other.x ? -1 : 1;
        const adjacent = Math.abs(pet.x - other.x) === size && pet.y === other.y;
        const farRoom = side < 0 ? right - other.x - size : other.x - size - left;
        const nearRoom = side < 0 ? pet.x - left : right - pet.x;
        // Cross on the first departure, then alternate unless the near side is cramped.
        const cross = other.sleep && adjacent && farRoom >= MIN_OUTING &&
            (!this._skipPass || nearRoom < MIN_OUTING);
        if (this.atBottom) {
            // If sleep began while apart, return to the launch point first.
            pet.returning = other.sleep && !adjacent;
            const start = cross ? other.x - side * size : pet.x;
            const distance = this._speed(pet) * (12 + Math.random() * 8);
            pet.targetX = Math.round(clamp(start + (cross ? -side : side) * distance, left, right));
            pet.targetY = bottom;
            return;
        }

        let x = Math.round(left + Math.random() * (right - left));
        let y = Math.round(top + Math.random() * (bottom - top));
        if (cross) {
            x = other.x - side * (size + MIN_OUTING + Math.round(Math.random() * (farRoom - MIN_OUTING)));
            const rise = Math.floor(Math.abs(x - pet.x) / 2);
            y = clamp(y, pet.y - rise, pet.y + rise);
        } else if (Math.hypot(x - pet.x, y - pet.y) < size) {
            x = pet.x < (left + right) / 2 ? right : left;
            y = pet.y < (top + bottom) / 2 ? bottom : top;
        }
        pet.targetX = x;
        pet.targetY = y;
        if (!other.sleep)
            return;
        // Visit the nearer available side without ever resting on the sleeper.
        pet.meetX = this._beside(other, x);
        pet.meetY = other.y;
        if (Math.abs(x - other.x) < size && Math.abs(y - other.y) < size)
            pet.targetX = pet.meetX < other.x ? left : right;
    }

    _beside(other, x) {
        const {left, right} = this._bounds;
        const offset = x < other.x ? -this._size : this._size;
        const near = other.x + offset;
        if (near >= left && near <= right)
            return near;
        const far = clamp(other.x - offset, left, right);
        // On a narrow work area a centered pet may leave no full slot on either side.
        if (Math.abs(far - other.x) < this._size) {
            other.x = far + offset;
            other.sprite.setPosition(other.x, other.y);
        }
        return far;
    }

    _speed(pet) {
        if (pet.sprite.mood === 'low')
            return this.atBottom ? 26 : 48;
        const id = pet.sprite.id;
        const idx = this._pets.indexOf(pet);
        const base = BASE_SPEEDS[id] ?? (idx % 2 === 0 ? 42 : 46);
        return base * (this.atBottom ? 1 : 2);
    }

    _endPass(pet) {
        pet.pass = null;
        pet.sprite.setTranslation?.(0, 0);
        pet.sprite.setPassing?.(false);
    }

    _stop(pet) {
        if (!pet.moving)
            return;
        pet.sprite.setWalking(false, 0, false);
        if (pet.pass) {
            // A hold or quota change mid-arc must leave both pets on clear ground.
            pet.x = pet.pass.x;
            pet.y = pet.pass.y;
            this._endPass(pet);
        }
        pet.x = Math.round(pet.x);
        pet.y = Math.round(pet.y);
        pet.sprite.setPosition(pet.x, pet.y);
        pet.moving = false;
    }

    _clearTimer() {
        if (this._timer !== null) {
            clearTimeout(this._timer);
            this._timer = null;
        }
        if (this._rafId !== null) {
            if (typeof globalThis.cancelAnimationFrame === 'function')
                globalThis.cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    pause() {
        this._clearTimer();
        for (const pet of this._pets) {
            pet.blocked = true;
            this._stop(pet);
        }
    }

    destroy() {
        this.pause();
    }

    sync(blocked, held = () => false) {
        if (blocked || !this._bounds || !this._pets.length) {
            this.pause();
            return;
        }
        const time = this._now();
        if (this._pets.some(p => p.sleep !== (p.sprite.mood === 'depleted'))) {
            for (const pet of this._pets)
                this._stop(pet);
            this._skipPass = false;
            this._depart(time);
        }
        for (const pet of this._pets) {
            const stop = pet.sleep || pet.sprite.visible === false || held(pet.sprite);
            if (stop)
                this._stop(pet);
            else if (pet.blocked)
                pet.ready = Math.max(pet.ready, time + GRACE_MS);
            pet.blocked = stop;
        }
        this._schedule(time);
    }

    _schedule(time) {
        this._clearTimer();
        const ready = Math.min(...this._pets.map(p => p.blocked ? Infinity : p.ready));
        if (!Number.isFinite(ready))
            return;
        this._last = Math.max(time, ready - FRAME_MS);
        const delay = Math.max(FRAME_MS, Math.ceil(ready - time));

        // When actively walking in a browser/Electron window, drive frames with requestAnimationFrame
        // for silky smooth 60Hz/120Hz/144Hz/240Hz display pacing.
        if (this._useRaf && delay === FRAME_MS) {
            const stepRaf = () => {
                this._rafId = null;
                const tick = this._now();
                this._advance(tick, Math.min(80, Math.max(0, tick - this._last)));
                // An encounter can synchronously pause us or start a new schedule.
                if (this._timer !== null || this._rafId !== null || !this._bounds || this._pets.every(p => p.blocked))
                    return;
                if (this._pets.some(p => !p.blocked && p.ready <= tick)) {
                    this._last = tick;
                    this._rafId = globalThis.requestAnimationFrame(stepRaf);
                    return;
                }
                this._schedule(tick);
            };
            this._rafId = globalThis.requestAnimationFrame(stepRaf);
            return;
        }

        const run = () => {
            this._timer = null;
            const tick = this._now();
            if (this._useRaf && delay > FRAME_MS) {
                this._schedule(tick);
                return;
            }
            this._advance(tick, Math.min(80, Math.max(0, tick - this._last)));
            // An encounter can synchronously pause us or start a new schedule.
            if (this._timer !== null || this._rafId !== null || !this._bounds || this._pets.every(p => p.blocked))
                return;
            if (delay === FRAME_MS && this._pets.some(p => !p.blocked && p.ready <= tick)) {
                this._last = tick;
                this._timer = setTimeout(run, FRAME_MS);
                return;
            }
            this._schedule(tick);
        };
        this._timer = setTimeout(run, delay);
    }

    _launch(pet, other, ux, uy) {
        const {left, right, top, bottom} = this._bounds;
        const size = this._size;
        // Distance along this leg to the first exit from the sleeper's box.
        const exitX = ux ? (other.x + Math.sign(ux) * size - pet.x) / ux : Infinity;
        const exitY = uy ? (other.y + Math.sign(uy) * size - pet.y) / uy : Infinity;
        const length = Math.min(exitX, exitY);
        // Bend perpendicular to travel, including on nearly vertical approaches.
        const offset = (pet.x - other.x) * uy - (pet.y - other.y) * ux;
        const direction = offset === 0 ? (ux < 0 ? -1 : 1) : Math.sign(offset);
        let lift = direction * Math.min(size, length / 2);
        const peakX = pet.x + ux * length / 2 + uy * lift;
        const peakY = pet.y + uy * length / 2 - ux * lift;
        if (peakX < left || peakX > right || peakY < top || peakY > bottom)
            lift = -lift;
        pet.pass = {x: pet.x, y: pet.y, length, lift, travelled: 0};
        pet.sprite.setPassing?.(true);
    }

    _move(pet, other, dt) {
        const dx = pet.targetX - pet.x;
        const dy = pet.targetY - pet.y;
        const distance = Math.hypot(dx, dy);
        if (!distance)
            return true;
        const facing = dx ? Math.sign(dx) : 0;
        if (facing)
            pet.sprite.setFacing?.(facing);
        pet.sprite.setWalking(true, facing, pet.sprite.mood === 'low');
        pet.moving = true;
        const ux = dx / distance;
        const uy = dy / distance;
        const size = this._size;
        let step = Math.min(distance, this._speed(pet) * dt / 1000);
        if (other?.sleep && !pet.pass &&
            Math.abs(pet.x + ux * step - other.x) < size && Math.abs(pet.y + uy * step - other.y) < size)
            this._launch(pet, other, ux, uy);
        if (pet.pass) {
            const pass = pet.pass;
            step = Math.min(distance, size * 1.2 * dt / 1000);
            pass.travelled += step;
            const progress = Math.min(1, pass.travelled / pass.length);
            const {left, right, top, bottom} = this._bounds;
            const lift = pass.lift * 4 * progress * (1 - progress);
            const x = pet.x + ux * step;
            const y = pet.y + uy * step;
            pet.sprite.setTranslation?.(
                clamp(uy * lift, left - x, right - x),
                clamp(-ux * lift, top - y, bottom - y),
            );
            if (progress === 1 || step === distance) {
                this._endPass(pet);
                this._skipPass = true;
            }
        }
        pet.x = step === distance ? pet.targetX : pet.x + ux * step;
        pet.y = step === distance ? pet.targetY : pet.y + uy * step;
        pet.sprite.setPosition(pet.x, pet.y);
        return step === distance;
    }

    _advance(time, dt) {
        if (this._pets.length === 1) {
            const pet = this._pets[0];
            if (pet.blocked || time < pet.ready)
                return;
            if (!this._move(pet, null, dt))
                return;
            this._stop(pet);
            pet.ready = time + 3000 + Math.random() * 5000;
            if (!this.atBottom && !pet.returning) {
                pet.returning = true;
                pet.targetX = pet.homeX;
                pet.targetY = pet.homeY;
            } else {
                pet.returning = false;
                this._targetSolo(pet);
            }
            return;
        }

        if (this._pets.length >= 3) {
            this._advanceMulti(time, dt);
            return;
        }

        const [a, b] = this._pets;
        for (const pet of this._pets) {
            if (pet.blocked || time < pet.ready)
                continue;
            const other = pet === a ? b : a;
            if (this.atBottom && pet.returning)
                pet.targetX = other.x + (pet.x < other.x ? -this._size : this._size);
            if (!this._move(pet, other, dt))
                continue;
            this._stop(pet);
            if (!pet.returning) {
                pet.returning = true;
                if (!this.atBottom) {
                    pet.targetX = pet.meetX;
                    pet.targetY = pet.meetY;
                }
                pet.ready = time + 3000 + Math.random() * 5000;
            } else if (this.atBottom || other.blocked || other.ready === Infinity) {
                this._stop(other);
                this._depart(time);
                if (!other.blocked || other.sleep)
                    this._onMeet();
                return;
            } else {
                pet.ready = Infinity;
            }
        }
    }

    _advanceMulti(time, dt) {
        const {left, right, top, bottom} = this._bounds;
        for (const pet of this._pets) {
            if (pet.blocked || time < pet.ready)
                continue;
            const sleeper = this._nearestSleeper(pet);
            if (pet.returning && pet.partner && pet.partner.sprite.visible !== false) {
                const slotX = this._beside(pet.partner, pet.x);
                pet.targetX = clamp(slotX, left, right);
                pet.targetY = this.atBottom ? bottom : clamp(pet.partner.y, top, bottom);
            }
            if (!this._move(pet, sleeper, dt))
                continue;
            this._stop(pet);
            if (!pet.returning) {
                const partner = this._pickPartner(pet);
                if (partner) {
                    pet.returning = true;
                    pet.partner = partner;
                    pet.targetX = clamp(this._beside(partner, pet.x), left, right);
                    pet.targetY = this.atBottom ? bottom : clamp(partner.y, top, bottom);
                    pet.ready = time + 3000 + Math.random() * 5000;
                } else {
                    pet.ready = time + 3000 + Math.random() * 5000;
                    this._targetMulti(pet);
                }
            } else {
                const partner = pet.partner;
                pet.returning = false;
                pet.partner = null;
                pet.ready = time + 3000 + Math.random() * 5000;
                this._targetMulti(pet);
                if (partner && partner.sprite.visible !== false && (!partner.blocked || partner.sleep)) {
                    this._stop(partner);
                    this._onMeet(pet.sprite.id, partner.sprite.id);
                    return;
                }
            }
        }
    }
}
