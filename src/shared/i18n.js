/**
 * Internationalization (i18n) utilities for Node.js main process and Electron renderer.
 * Zero runtime dependencies; synchronous ESM imports without node:fs.
 */

import zhCN from './i18n/zh-CN.js';
import enUS from './i18n/en-US.js';

export const SUPPORTED_LOCALES = Object.freeze(['zh-CN', 'en-US']);

export const DICTIONARIES = Object.freeze({
    'zh-CN': zhCN,
    'en-US': enUS,
});

function detectSystemLocale() {
    try {
        const sys = Intl.DateTimeFormat().resolvedOptions().locale;
        if (typeof sys === 'string' && sys.toLowerCase().startsWith('zh')) {
            return 'zh-CN';
        }
    } catch {
        // Fallback below
    }
    return 'en-US';
}

function detectSystemTimeZone() {
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (typeof tz === 'string' && tz.trim()) {
            return tz.trim();
        }
    } catch {
        // Fallback below
    }
    return 'UTC';
}

/**
 * Resolve a locale preference ('auto', 'zh-CN', 'en-US', or language tag) into a supported locale.
 */
export function resolveLocale(pref = 'auto') {
    if (pref === 'zh-CN' || pref === 'en-US') {
        return pref;
    }
    if (typeof pref === 'string') {
        const normalized = pref.trim();
        if (normalized && normalized.toLowerCase() !== 'auto') {
            const lower = normalized.toLowerCase();
            if (lower === 'zh' || lower.startsWith('zh-') || lower.startsWith('zh_')) {
                return 'zh-CN';
            }
            if (lower === 'en' || lower.startsWith('en-') || lower.startsWith('en_')) {
                return 'en-US';
            }
        }
    }
    return detectSystemLocale();
}

/**
 * Resolve and validate an IANA time zone identifier. Falls back to system time zone or 'UTC'.
 */
export function resolveTimeZone(pref = 'auto') {
    if (typeof pref === 'string') {
        const trimmed = pref.trim();
        if (trimmed && trimmed.toLowerCase() !== 'auto') {
            try {
                // Validates the IANA timezone name via Intl
                new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
                return trimmed;
            } catch {
                // Invalid timezone falls back to system timezone
            }
        }
    }
    return detectSystemTimeZone();
}

/**
 * Return a compact display label for a timezone (e.g., 'CST', 'GMT+8', 'UTC', 'PST').
 */
export function formatTimeZoneShort(timeZone = 'auto', locale = 'zh-CN', epochMs = Date.now()) {
    const tz = resolveTimeZone(timeZone);
    const loc = resolveLocale(locale);
    try {
        const parts = new Intl.DateTimeFormat(loc, {
            timeZone: tz,
            timeZoneName: 'short',
        }).formatToParts(epochMs);
        const tzPart = parts.find(part => part.type === 'timeZoneName')?.value;
        if (tzPart) {
            return tzPart;
        }
    } catch {
        // Fallback to raw IANA name
    }
    return tz;
}

/**
 * Translate a key with {param} interpolation.
 * Falls back to 'zh-CN' dictionary, then to the key itself.
 */
export function t(key, params = {}, locale = 'zh-CN') {
    const resolved = resolveLocale(locale);
    const dict = DICTIONARIES[resolved] ?? DICTIONARIES['zh-CN'];
    const template = Object.hasOwn(dict, key)
        ? dict[key]
        : (Object.hasOwn(DICTIONARIES['zh-CN'], key) ? DICTIONARIES['zh-CN'][key] : String(key));

    if (!params || typeof params !== 'object') {
        return template;
    }

    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => {
        if (!Object.hasOwn(params, name) || params[name] === undefined || params[name] === null) {
            return match;
        }
        return String(params[name]);
    });
}

/**
 * Format a duration in minutes into a localized countdown string.
 * Examples:
 * - zh-CN: 1563 -> '1天2小时3分钟', 4320 -> '3天', 45 -> '45分钟'
 * - en-US: 1563 -> '1d 2h 3m',     4320 -> '3d',  45 -> '45m'
 */
export function formatCountdown(minutes, locale = 'zh-CN') {
    const resolved = resolveLocale(locale);
    const left = Math.max(1, Math.round(Number(minutes) || 0));
    const days = Math.floor(left / 1440);
    const hours = Math.floor(left / 60) % 24;
    const mins = left % 60;

    if (resolved === 'en-US') {
        const parts = [];
        if (days) parts.push(`${days}d`);
        if (hours) parts.push(`${hours}h`);
        if (mins) parts.push(`${mins}m`);
        return parts.join(' ');
    }

    const parts = [];
    if (days) parts.push(`${days}天`);
    if (hours) parts.push(`${hours}小时`);
    if (mins) parts.push(`${mins}分钟`);
    return parts.join('');
}

/**
 * Format a Unix timestamp (seconds) into a localized date+time string in the given time zone.
 */
export function formatDateTime(epochSec, { locale = 'zh-CN', timeZone = 'auto' } = {}) {
    if (!Number.isFinite(epochSec)) {
        return '';
    }
    const resolvedLocale = resolveLocale(locale);
    const resolvedTz = resolveTimeZone(timeZone);
    if (resolvedLocale === 'zh-CN') {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: resolvedTz,
            month: 'numeric',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
        }).formatToParts(epochSec * 1000);
        const get = type => parts.find(p => p.type === type)?.value ?? '';
        return `${get('month')}月${get('day')}日 ${get('hour')}:${get('minute')}:${get('second')}`;
    }
    const formatter = new Intl.DateTimeFormat(resolvedLocale, {
        timeZone: resolvedTz,
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    });
    return formatter.format(epochSec * 1000);
}
