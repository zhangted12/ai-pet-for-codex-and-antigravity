/**
 * Procedural Web Audio sound effects, ambient focus soundscapes, and optional TTS.
 * Pure browser-safe ESM with zero runtime dependencies.
 * Safely no-ops in headless Node.js or environments without Web Audio / SpeechSynthesis.
 */

export const AMBIENT_TRACKS = Object.freeze([
    Object.freeze({ id: 'rain', icon: '🌧️', zh: '窗外细雨', en: 'Gentle Rain' }),
    Object.freeze({ id: 'fireplace', icon: '🔥', zh: '温暖壁炉', en: 'Warm Fireplace' }),
    Object.freeze({ id: 'ocean', icon: '🌊', zh: '海浪潮汐', en: 'Ocean Waves' }),
    Object.freeze({ id: 'cafe', icon: '☕', zh: '街角咖啡馆', en: 'Cozy Cafe' }),
    Object.freeze({ id: 'lofi', icon: '🎵', zh: 'Lo-Fi 专注律动', en: 'Lo-Fi Focus' }),
]);

const VALID_TRACK_IDS = new Set(AMBIENT_TRACKS.map(track => track.id));

const PET_VOICE_PROFILES = Object.freeze({
    codex: Object.freeze({ pitch: 0.95, rate: 1.02 }),
    antigravity: Object.freeze({ pitch: 1.25, rate: 1.08 }),
    claude: Object.freeze({ pitch: 1.05, rate: 0.98 }),
    cursor: Object.freeze({ pitch: 0.9, rate: 1.05 }),
    copilot: Object.freeze({ pitch: 1.15, rate: 1.03 }),
});

const KEY_BEAT_FREQS = Object.freeze([329.63, 392.0, 440.0, 523.25, 587.33]);

const LOFI_CHORDS = Object.freeze([
    // Cmaj9 (warm pentatonic/jazz voicing)
    [261.63, 329.63, 392.0, 493.88, 587.33],
    // Am9
    [220.0, 261.63, 329.63, 392.0, 493.88],
    // Fmaj7
    [174.61, 220.0, 261.63, 329.63, 392.0],
    // G6
    [196.0, 246.94, 293.66, 329.63, 392.0],
]);

function clamp01(value, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num))
        return fallback;
    return Math.min(1, Math.max(0, num));
}

function getAudioContextCtor() {
    if (typeof globalThis === 'undefined')
        return null;
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

function getSpeechSynthesisApi() {
    if (typeof globalThis === 'undefined')
        return null;
    const win = globalThis.window ?? globalThis;
    if (!win || !win.speechSynthesis || typeof win.SpeechSynthesisUtterance !== 'function')
        return null;
    return {
        synth: win.speechSynthesis,
        Utterance: win.SpeechSynthesisUtterance,
    };
}

function normalizeLocale(locale) {
    if (typeof locale !== 'string' || !locale.trim())
        return 'zh-CN';
    const trimmed = locale.trim();
    if (trimmed.toLowerCase().startsWith('zh'))
        return 'zh-CN';
    if (trimmed.toLowerCase().startsWith('en'))
        return 'en-US';
    return trimmed;
}

function createNoiseBuffer(ctx, durationSec, color = 'white') {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);

    if (color === 'pink') {
        // Paul Kellet's pink noise approximation
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < length; i += 1) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
            b6 = white * 0.115926;
        }
    } else if (color === 'brown') {
        let lastOut = 0;
        for (let i = 0; i < length; i += 1) {
            const white = Math.random() * 2 - 1;
            lastOut = (lastOut + 0.02 * white) / 1.02;
            output[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
        }
    } else {
        for (let i = 0; i < length; i += 1) {
            output[i] = (Math.random() * 2 - 1) * 0.5;
        }
    }

    return buffer;
}

export class SoundEngine {
    constructor(options = {}) {
        const cfg = options && typeof options === 'object' ? options : {};
        this._sfxEnabled = cfg.sfxEnabled !== undefined ? Boolean(cfg.sfxEnabled) : true;
        this._ttsEnabled = cfg.ttsEnabled !== undefined ? Boolean(cfg.ttsEnabled) : false;
        this._volume = clamp01(cfg.volume, 0.55);
        this._ambientVolume = clamp01(cfg.ambientVolume, 0.35);

        this._ctx = null;
        this._ambientTrack = null;
        this._ambientSession = null;
        this._keyBeatIndex = 0;
        this._destroyed = false;
    }

    setConfig(config = {}) {
        if (!config || typeof config !== 'object')
            return this.getState();

        if (config.sfxEnabled !== undefined) {
            this._sfxEnabled = Boolean(config.sfxEnabled);
        }
        if (config.ttsEnabled !== undefined) {
            this._ttsEnabled = Boolean(config.ttsEnabled);
            if (!this._ttsEnabled) {
                this.stopSpeaking();
            }
        }
        if (config.volume !== undefined) {
            this._volume = clamp01(config.volume, this._volume);
        }
        if (config.ambientVolume !== undefined) {
            this.setAmbientVolume(config.ambientVolume);
        }
        return this.getState();
    }

    setAmbientVolume(v) {
        this._ambientVolume = clamp01(v, this._ambientVolume);
        if (this._ambientSession && this._ambientSession.masterGain && this._ctx) {
            try {
                const now = this._ctx.currentTime;
                this._ambientSession.masterGain.gain.cancelScheduledValues(now);
                this._ambientSession.masterGain.gain.setTargetAtTime(this._ambientVolume, now, 0.08);
            } catch {
                // Ignore audio parameter scheduling issues on closed contexts
            }
        }
        return this._ambientVolume;
    }

    getState() {
        const speechApi = getSpeechSynthesisApi();
        return {
            sfxEnabled: this._sfxEnabled,
            ttsEnabled: this._ttsEnabled,
            volume: this._volume,
            ambientVolume: this._ambientVolume,
            ambientTrack: this._ambientTrack,
            ambientPlaying: Boolean(this._ambientSession && this._ambientTrack),
            speaking: Boolean(speechApi && speechApi.synth.speaking),
            audioSupported: Boolean(getAudioContextCtor()),
            ttsSupported: Boolean(speechApi),
        };
    }

    _ensureContext() {
        if (this._destroyed)
            return null;

        if (!this._ctx) {
            const AudioCtx = getAudioContextCtor();
            if (!AudioCtx)
                return null;
            try {
                this._ctx = new AudioCtx();
            } catch {
                return null;
            }
        }

        if (this._ctx.state === 'suspended' && typeof this._ctx.resume === 'function') {
            try {
                const maybePromise = this._ctx.resume();
                if (maybePromise && typeof maybePromise.catch === 'function') {
                    maybePromise.catch(() => {});
                }
            } catch {
                // Ignore autoplay resume rejection
            }
        }

        return this._ctx;
    }

    _canPlaySfx() {
        return !this._destroyed && this._sfxEnabled && this._volume > 0;
    }

    _playTone(ctx, {
        type = 'sine',
        freq = 440,
        endFreq = null,
        startOffset = 0,
        duration = 0.16,
        attack = 0.012,
        gain = 0.25,
    }) {
        const now = ctx.currentTime + startOffset;
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        const peak = Math.max(0.0001, gain * this._volume);

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null && endFreq !== freq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }

        amp.gain.setValueAtTime(0.0001, now);
        amp.gain.linearRampToValueAtTime(peak, now + Math.min(attack, duration * 0.45));
        amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(amp);
        amp.connect(ctx.destination);

        osc.onended = () => {
            try {
                osc.disconnect();
                amp.disconnect();
            } catch {
                // Already disconnected
            }
        };

        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    /**
     * Warm rising two-tone sine chime for headpats.
     */
    playPat() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        this._playTone(ctx, { type: 'sine', freq: 523.25, endFreq: 587.33, startOffset: 0, duration: 0.14, gain: 0.22 });
        this._playTone(ctx, { type: 'sine', freq: 659.25, endFreq: 783.99, startOffset: 0.09, duration: 0.2, gain: 0.24 });
        return true;
    }

    /**
     * Playful double pop/bloop for feeding snacks.
     */
    playFeed() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        this._playTone(ctx, { type: 'triangle', freq: 290, endFreq: 540, startOffset: 0, duration: 0.09, attack: 0.008, gain: 0.24 });
        this._playTone(ctx, { type: 'sine', freq: 380, endFreq: 720, startOffset: 0.1, duration: 0.11, attack: 0.008, gain: 0.26 });
        return true;
    }

    /**
     * Bright metallic coin clink (B5 -> E6).
     */
    playCoin() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        // B5 (987.77 Hz) -> E6 (1318.51 Hz) with light harmonic sparkle
        this._playTone(ctx, { type: 'sine', freq: 987.77, startOffset: 0, duration: 0.09, attack: 0.005, gain: 0.24 });
        this._playTone(ctx, { type: 'triangle', freq: 1975.53, startOffset: 0, duration: 0.07, attack: 0.004, gain: 0.08 });
        this._playTone(ctx, { type: 'sine', freq: 1318.51, startOffset: 0.075, duration: 0.26, attack: 0.006, gain: 0.28 });
        this._playTone(ctx, { type: 'triangle', freq: 2637.02, startOffset: 0.075, duration: 0.16, attack: 0.005, gain: 0.07 });
        return true;
    }

    /**
     * Uplifting 4-note major arpeggio fanfare for level-up & achievements.
     */
    playLevelUp() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
            const isLast = idx === notes.length - 1;
            const offset = idx * 0.085;
            const duration = isLast ? 0.42 : 0.16;
            this._playTone(ctx, { type: 'triangle', freq, startOffset: offset, duration, attack: 0.008, gain: isLast ? 0.28 : 0.22 });
            this._playTone(ctx, { type: 'sine', freq: freq * 2, startOffset: offset, duration: duration * 0.75, attack: 0.01, gain: 0.08 });
        });
        return true;
    }

    /**
     * Gentle resonant bell chord for Pomodoro completion.
     */
    playPomodoroDone() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        const chord = [523.25, 659.25, 783.99, 987.77];
        chord.forEach((freq, idx) => {
            this._playTone(ctx, {
                type: 'sine',
                freq,
                startOffset: idx * 0.045,
                duration: 0.95,
                attack: 0.015,
                gain: 0.17 - idx * 0.02,
            });
        });
        return true;
    }

    /**
     * Crisp two-beep attention chime for alerts and quota warnings.
     */
    playAlert() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        this._playTone(ctx, { type: 'sine', freq: 880, startOffset: 0, duration: 0.1, attack: 0.006, gain: 0.22 });
        this._playTone(ctx, { type: 'sine', freq: 1108.73, startOffset: 0.13, duration: 0.15, attack: 0.006, gain: 0.24 });
        return true;
    }

    /**
     * Super-soft, pleasant wooden/marimba tap for Bongo typing beats.
     */
    playKeyBeat() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        const baseFreq = KEY_BEAT_FREQS[this._keyBeatIndex % KEY_BEAT_FREQS.length];
        this._keyBeatIndex += 1;
        const jitter = 0.985 + Math.random() * 0.03;
        this._playTone(ctx, {
            type: 'sine',
            freq: baseFreq * jitter,
            endFreq: baseFreq * 0.86,
            startOffset: 0,
            duration: 0.045,
            attack: 0.003,
            gain: 0.09,
        });
        return true;
    }

    /**
     * Subtle soft UI tick for button interactions.
     */
    playClick() {
        if (!this._canPlaySfx())
            return false;
        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        this._playTone(ctx, {
            type: 'sine',
            freq: 680,
            endFreq: 480,
            startOffset: 0,
            duration: 0.03,
            attack: 0.002,
            gain: 0.11,
        });
        return true;
    }

    /**
     * Start a procedural ambient focus soundscape.
     */
    startAmbient(trackId) {
        if (this._destroyed || !VALID_TRACK_IDS.has(trackId))
            return false;

        this.stopAmbient();

        const ctx = this._ensureContext();
        if (!ctx)
            return false;

        const session = {
            trackId,
            masterGain: ctx.createGain(),
            nodes: [],
            sources: [],
            timers: [],
        };

        const now = ctx.currentTime;
        session.masterGain.gain.setValueAtTime(0.0001, now);
        session.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, this._ambientVolume), now + 0.6);
        session.masterGain.connect(ctx.destination);
        session.nodes.push(session.masterGain);

        if (trackId === 'rain') {
            this._buildRainTrack(ctx, session);
        } else if (trackId === 'fireplace') {
            this._buildFireplaceTrack(ctx, session);
        } else if (trackId === 'ocean') {
            this._buildOceanTrack(ctx, session);
        } else if (trackId === 'cafe') {
            this._buildCafeTrack(ctx, session);
        } else if (trackId === 'lofi') {
            this._buildLofiTrack(ctx, session);
        }

        this._ambientSession = session;
        this._ambientTrack = trackId;
        return true;
    }

    _buildRainTrack(ctx, session) {
        const pinkBuf = createNoiseBuffer(ctx, 4, 'pink');
        const whiteBuf = createNoiseBuffer(ctx, 3, 'white');

        const baseSrc = ctx.createBufferSource();
        baseSrc.buffer = pinkBuf;
        baseSrc.loop = true;

        const bandPass = ctx.createBiquadFilter();
        bandPass.type = 'bandpass';
        bandPass.frequency.value = 1150;
        bandPass.Q.value = 0.65;

        const bedGain = ctx.createGain();
        bedGain.gain.value = 0.55;

        // Soft top-end drizzle layer
        const drizzleSrc = ctx.createBufferSource();
        drizzleSrc.buffer = whiteBuf;
        drizzleSrc.loop = true;

        const drizzleFilter = ctx.createBiquadFilter();
        drizzleFilter.type = 'bandpass';
        drizzleFilter.frequency.value = 2800;
        drizzleFilter.Q.value = 1.1;

        const drizzleGain = ctx.createGain();
        drizzleGain.gain.value = 0.08;

        // Subtle modulation so rainfall breathes naturally
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 0.18;
        lfoGain.gain.value = 220;
        lfo.connect(lfoGain);
        lfoGain.connect(bandPass.frequency);

        baseSrc.connect(bandPass);
        bandPass.connect(bedGain);
        bedGain.connect(session.masterGain);

        drizzleSrc.connect(drizzleFilter);
        drizzleFilter.connect(drizzleGain);
        drizzleGain.connect(session.masterGain);

        baseSrc.start();
        drizzleSrc.start();
        lfo.start();

        session.sources.push(baseSrc, drizzleSrc, lfo);
        session.nodes.push(baseSrc, bandPass, bedGain, drizzleSrc, drizzleFilter, drizzleGain, lfo, lfoGain);

        // Occasional delicate water droplet pings
        const dropTimer = setInterval(() => {
            if (this._ambientSession !== session || !this._ctx)
                return;
            if (Math.random() > 0.45)
                return;
            try {
                const now = ctx.currentTime;
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                const startFreq = 900 + Math.random() * 900;
                osc.type = 'sine';
                osc.frequency.setValueAtTime(startFreq, now);
                osc.frequency.exponentialRampToValueAtTime(startFreq * 1.35, now + 0.055);
                g.gain.setValueAtTime(0.0001, now);
                g.gain.linearRampToValueAtTime(0.035, now + 0.008);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
                osc.connect(g);
                g.connect(session.masterGain);
                osc.onended = () => {
                    try {
                        osc.disconnect();
                        g.disconnect();
                    } catch {
                        // Ignore
                    }
                };
                osc.start(now);
                osc.stop(now + 0.08);
            } catch {
                // Ignore
            }
        }, 420);
        session.timers.push(dropTimer);
    }

    _buildFireplaceTrack(ctx, session) {
        const brownBuf = createNoiseBuffer(ctx, 4, 'brown');
        const crackleBuf = createNoiseBuffer(ctx, 0.06, 'white');

        const rumbleSrc = ctx.createBufferSource();
        rumbleSrc.buffer = brownBuf;
        rumbleSrc.loop = true;

        const lowPass = ctx.createBiquadFilter();
        lowPass.type = 'lowpass';
        lowPass.frequency.value = 230;
        lowPass.Q.value = 0.8;

        const rumbleGain = ctx.createGain();
        rumbleGain.gain.value = 0.85;

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 0.35;
        lfoGain.gain.value = 45;
        lfo.connect(lfoGain);
        lfoGain.connect(lowPass.frequency);

        rumbleSrc.connect(lowPass);
        lowPass.connect(rumbleGain);
        rumbleGain.connect(session.masterGain);

        rumbleSrc.start();
        lfo.start();

        session.sources.push(rumbleSrc, lfo);
        session.nodes.push(rumbleSrc, lowPass, rumbleGain, lfo, lfoGain);

        // Gentle wood crackle bursts
        const crackleTimer = setInterval(() => {
            if (this._ambientSession !== session || !this._ctx)
                return;
            if (Math.random() > 0.55)
                return;
            try {
                const now = ctx.currentTime;
                const src = ctx.createBufferSource();
                src.buffer = crackleBuf;
                const bp = ctx.createBiquadFilter();
                bp.type = 'bandpass';
                bp.frequency.value = 1800 + Math.random() * 2400;
                bp.Q.value = 2.4;
                const g = ctx.createGain();
                const peak = 0.06 + Math.random() * 0.12;
                const dur = 0.015 + Math.random() * 0.03;
                g.gain.setValueAtTime(0.0001, now);
                g.gain.linearRampToValueAtTime(peak, now + 0.003);
                g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

                src.connect(bp);
                bp.connect(g);
                g.connect(session.masterGain);
                src.onended = () => {
                    try {
                        src.disconnect();
                        bp.disconnect();
                        g.disconnect();
                    } catch {
                        // Ignore
                    }
                };
                src.start(now);
                src.stop(now + dur + 0.01);
            } catch {
                // Ignore
            }
        }, 260);
        session.timers.push(crackleTimer);
    }

    _buildOceanTrack(ctx, session) {
        const pinkBuf = createNoiseBuffer(ctx, 5, 'pink');
        const surfSrc = ctx.createBufferSource();
        surfSrc.buffer = pinkBuf;
        surfSrc.loop = true;

        const lowPass = ctx.createBiquadFilter();
        lowPass.type = 'lowpass';
        lowPass.frequency.value = 520;
        lowPass.Q.value = 0.7;

        const waveGain = ctx.createGain();
        waveGain.gain.value = 0.48;

        // Slow surf wave LFO (~9s period)
        const waveLfo = ctx.createOscillator();
        waveLfo.type = 'sine';
        waveLfo.frequency.value = 0.11;

        const filterMod = ctx.createGain();
        filterMod.gain.value = 340;
        waveLfo.connect(filterMod);
        filterMod.connect(lowPass.frequency);

        const ampMod = ctx.createGain();
        ampMod.gain.value = 0.28;
        waveLfo.connect(ampMod);
        ampMod.connect(waveGain.gain);

        surfSrc.connect(lowPass);
        lowPass.connect(waveGain);
        waveGain.connect(session.masterGain);

        surfSrc.start();
        waveLfo.start();

        session.sources.push(surfSrc, waveLfo);
        session.nodes.push(surfSrc, lowPass, waveGain, waveLfo, filterMod, ampMod);
    }

    _buildCafeTrack(ctx, session) {
        const brownBuf = createNoiseBuffer(ctx, 5, 'brown');
        const pinkBuf = createNoiseBuffer(ctx, 4, 'pink');

        // Warm low murmur bed
        const bedSrc = ctx.createBufferSource();
        bedSrc.buffer = brownBuf;
        bedSrc.loop = true;

        const bedFilter = ctx.createBiquadFilter();
        bedFilter.type = 'lowpass';
        bedFilter.frequency.value = 480;

        const bedGain = ctx.createGain();
        bedGain.gain.value = 0.65;

        // Soft mid-band distant chatter ambiance
        const chatterSrc = ctx.createBufferSource();
        chatterSrc.buffer = pinkBuf;
        chatterSrc.loop = true;

        const chatterFilter = ctx.createBiquadFilter();
        chatterFilter.type = 'bandpass';
        chatterFilter.frequency.value = 920;
        chatterFilter.Q.value = 1.6;

        const chatterGain = ctx.createGain();
        chatterGain.gain.value = 0.16;

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.value = 0.22;
        lfoGain.gain.value = 0.06;
        lfo.connect(lfoGain);
        lfoGain.connect(chatterGain.gain);

        bedSrc.connect(bedFilter);
        bedFilter.connect(bedGain);
        bedGain.connect(session.masterGain);

        chatterSrc.connect(chatterFilter);
        chatterFilter.connect(chatterGain);
        chatterGain.connect(session.masterGain);

        bedSrc.start();
        chatterSrc.start();
        lfo.start();

        session.sources.push(bedSrc, chatterSrc, lfo);
        session.nodes.push(bedSrc, bedFilter, bedGain, chatterSrc, chatterFilter, chatterGain, lfo, lfoGain);
    }

    _buildLofiTrack(ctx, session) {
        // Soft vinyl hiss bed
        const hissBuf = createNoiseBuffer(ctx, 3, 'pink');
        const hissSrc = ctx.createBufferSource();
        hissSrc.buffer = hissBuf;
        hissSrc.loop = true;

        const hissFilter = ctx.createBiquadFilter();
        hissFilter.type = 'highpass';
        hissFilter.frequency.value = 1900;

        const hissGain = ctx.createGain();
        hissGain.gain.value = 0.055;

        // Warm low-pass bus for Rhodes-like chord pulses
        const chordBus = ctx.createBiquadFilter();
        chordBus.type = 'lowpass';
        chordBus.frequency.value = 1250;
        chordBus.Q.value = 0.7;

        const chordGain = ctx.createGain();
        chordGain.gain.value = 0.65;

        hissSrc.connect(hissFilter);
        hissFilter.connect(hissGain);
        hissGain.connect(session.masterGain);

        chordBus.connect(chordGain);
        chordGain.connect(session.masterGain);

        hissSrc.start();

        session.sources.push(hissSrc);
        session.nodes.push(hissSrc, hissFilter, hissGain, chordBus, chordGain);

        let chordIdx = 0;
        const triggerChord = () => {
            if (this._ambientSession !== session || !this._ctx)
                return;
            const chord = LOFI_CHORDS[chordIdx % LOFI_CHORDS.length];
            chordIdx += 1;

            try {
                const now = ctx.currentTime;
                chord.forEach((freq, idx) => {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
                    osc.frequency.setValueAtTime(freq, now);
                    osc.detune.setValueAtTime((idx - 2) * 3.5, now);

                    const startAt = now + idx * 0.035;
                    g.gain.setValueAtTime(0.0001, startAt);
                    g.gain.linearRampToValueAtTime(0.085, startAt + 0.14);
                    g.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.15);

                    osc.connect(g);
                    g.connect(chordBus);
                    osc.onended = () => {
                        try {
                            osc.disconnect();
                            g.disconnect();
                        } catch {
                            // Ignore
                        }
                    };
                    osc.start(startAt);
                    osc.stop(startAt + 2.25);
                });
            } catch {
                // Ignore
            }
        };

        // Play initial chord softly and pulse every 2.4s
        const initTimer = setTimeout(triggerChord, 80);
        const pulseTimer = setInterval(triggerChord, 2400);
        session.timers.push(initTimer, pulseTimer);
    }

    stopAmbient() {
        const session = this._ambientSession;
        this._ambientSession = null;
        this._ambientTrack = null;

        if (!session)
            return false;

        for (const timer of session.timers) {
            clearInterval(timer);
            clearTimeout(timer);
        }

        for (const source of session.sources) {
            try {
                if (typeof source.stop === 'function') {
                    source.stop();
                }
            } catch {
                // Source may have already stopped
            }
        }

        for (const node of session.nodes) {
            try {
                if (typeof node.disconnect === 'function') {
                    node.disconnect();
                }
            } catch {
                // Node already disconnected
            }
        }

        return true;
    }

    /**
     * Optional TTS voice cue using window.speechSynthesis ONLY when ttsEnabled === true.
     */
    speak(text, { petId = 'codex', locale = 'zh-CN' } = {}) {
        if (this._destroyed || !this._ttsEnabled)
            return false;
        const cleanText = typeof text === 'string' ? text.trim() : '';
        if (!cleanText)
            return false;

        const api = getSpeechSynthesisApi();
        if (!api)
            return false;

        try {
            api.synth.cancel();
            const utterance = new api.Utterance(cleanText);
            const key = typeof petId === 'string' ? petId.trim().toLowerCase() : 'codex';
            const profile = PET_VOICE_PROFILES[key] ?? { pitch: 1.0, rate: 1.0 };

            utterance.lang = normalizeLocale(locale);
            utterance.pitch = profile.pitch;
            utterance.rate = profile.rate;
            utterance.volume = clamp01(this._volume, 0.55);

            api.synth.speak(utterance);
            return true;
        } catch {
            return false;
        }
    }

    stopSpeaking() {
        const api = getSpeechSynthesisApi();
        if (!api)
            return false;
        try {
            api.synth.cancel();
            return true;
        } catch {
            return false;
        }
    }

    destroy() {
        this._destroyed = true;
        this.stopAmbient();
        this.stopSpeaking();

        if (this._ctx) {
            const ctx = this._ctx;
            this._ctx = null;
            if (ctx.state !== 'closed' && typeof ctx.close === 'function') {
                try {
                    const maybePromise = ctx.close();
                    if (maybePromise && typeof maybePromise.catch === 'function') {
                        maybePromise.catch(() => {});
                    }
                } catch {
                    // Ignore close errors
                }
            }
        }
    }
}
