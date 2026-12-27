import crypto from 'node:crypto';
import os from 'node:os';

const DEFAULT_MAX_CLIPBOARD = 20;
const MAX_CLIPBOARD_ENTRY_CHARS = 4000;
const PREVIEW_CHARS = 120;
const BYTES_PER_GB = 1024 ** 3;

function round1(value) {
    return Math.round(value * 10) / 10;
}

function round2(value) {
    return Math.round(value * 100) / 100;
}

function clamp(value, min, max) {
    if (!Number.isFinite(value))
        return min;
    return Math.min(max, Math.max(min, value));
}

function buildPreview(text) {
    const singleLine = text.replace(/\s+/g, ' ').trim();
    if (singleLine.length <= PREVIEW_CHARS)
        return singleLine;
    return `${singleLine.slice(0, PREVIEW_CHARS - 1)}…`;
}

export class SystemToolkit {
    constructor(options = {}) {
        this._os = options.osModule ?? os;
        this._now = typeof options.now === 'function' ? options.now : () => Date.now();
        this._maxClipboard = Math.max(1, Math.floor(Number(options.maxClipboard) || DEFAULT_MAX_CLIPBOARD));
        this._prevCpu = this._sampleCpuTotals();
        this._lastCpuPercent = this._computeCumulativePercent(this._prevCpu);
        this._clipboardHistory = [];
    }

    getSystemStats() {
        const currentCpu = this._sampleCpuTotals();
        const deltaTotal = currentCpu.total - this._prevCpu.total;
        const deltaIdle = currentCpu.idle - this._prevCpu.idle;

        let cpuPercent = this._lastCpuPercent;
        if (deltaTotal > 0) {
            const busyRatio = (deltaTotal - deltaIdle) / deltaTotal;
            cpuPercent = round1(clamp(busyRatio * 100, 0, 100));
            this._lastCpuPercent = cpuPercent;
            this._prevCpu = currentCpu;
        } else if (currentCpu.total > 0 && !Number.isFinite(cpuPercent)) {
            cpuPercent = this._computeCumulativePercent(currentCpu);
            this._lastCpuPercent = cpuPercent;
        }

        const totalMemBytes = Math.max(0, Number(this._os.totalmem?.() ?? 0));
        const freeMemBytes = Math.max(0, Number(this._os.freemem?.() ?? 0));
        const usedMemBytes = Math.max(0, totalMemBytes - freeMemBytes);

        const memTotalGb = round2(totalMemBytes / BYTES_PER_GB);
        const memUsedGb = round2(usedMemBytes / BYTES_PER_GB);
        const memPercent = totalMemBytes > 0
            ? round1(clamp((usedMemBytes / totalMemBytes) * 100, 0, 100))
            : 0;

        return {
            cpuPercent,
            memUsedGb,
            memTotalGb,
            memPercent,
            uptimeSec: Math.max(0, Math.floor(Number(this._os.uptime?.() ?? 0))),
            hostname: String(this._os.hostname?.() ?? ''),
            platform: String(this._os.platform?.() ?? process.platform),
            arch: String(this._os.arch?.() ?? process.arch),
            sampledAt: this._now(),
        };
    }

    recordClipboard(text) {
        if (typeof text !== 'string') {
            return { added: false, entry: null, history: this.getClipboardHistory() };
        }
        if (!text.trim()) {
            return { added: false, entry: null, history: this.getClipboardHistory() };
        }

        const clipped = text.length > MAX_CLIPBOARD_ENTRY_CHARS
            ? text.slice(0, MAX_CLIPBOARD_ENTRY_CHARS)
            : text;

        const existingIndex = this._clipboardHistory.findIndex(item => item.text === clipped);
        if (existingIndex !== -1) {
            this._clipboardHistory.splice(existingIndex, 1);
        }

        const entry = {
            id: `clip-${crypto.randomBytes(5).toString('hex')}`,
            text: clipped,
            preview: buildPreview(clipped),
            length: clipped.length,
            ts: this._now(),
        };

        this._clipboardHistory.unshift(entry);
        if (this._clipboardHistory.length > this._maxClipboard) {
            this._clipboardHistory.length = this._maxClipboard;
        }

        return {
            added: true,
            entry: { ...entry },
            history: this.getClipboardHistory(),
        };
    }

    getClipboardHistory() {
        return this._clipboardHistory.map(item => ({ ...item }));
    }

    clearClipboardHistory() {
        this._clipboardHistory = [];
        return [];
    }

    _sampleCpuTotals() {
        const cpus = typeof this._os.cpus === 'function' ? this._os.cpus() : [];
        let idle = 0;
        let total = 0;
        if (Array.isArray(cpus)) {
            for (const cpu of cpus) {
                const times = cpu?.times;
                if (!times || typeof times !== 'object')
                    continue;
                const coreIdle = Number(times.idle) || 0;
                const coreTotal = (Number(times.user) || 0)
                    + (Number(times.nice) || 0)
                    + (Number(times.sys) || 0)
                    + (Number(times.irq) || 0)
                    + coreIdle;
                idle += coreIdle;
                total += coreTotal;
            }
        }
        return { idle, total };
    }

    _computeCumulativePercent(snapshot) {
        if (!snapshot || snapshot.total <= 0)
            return 0;
        const busyRatio = (snapshot.total - snapshot.idle) / snapshot.total;
        return round1(clamp(busyRatio * 100, 0, 100));
    }
}
