import { createRequire } from 'node:module';
import {
    FIVE_HOUR_MINUTES,
    LABELS,
    LOW_QUOTA_THRESHOLD,
    WEEKLY_MINUTES,
    fiveHourRemaining,
    lowRemaining,
} from '../src/shared/quotaLogic.js';

const require = createRequire(import.meta.url);

export const URGENT_RESET_CARD_WINDOW_SEC = 72 * 3600;

export const DEFAULT_COOLDOWNS_MS = Object.freeze({
    low_quota: 30 * 60 * 1000,
    quota_recovered: 60 * 1000,
    reset_card_expiring: 6 * 60 * 60 * 1000,
    waiting_approval: 10 * 1000,
    completed: 10 * 1000,
    agent_activity: 10 * 1000,
});

const PROVIDER_DISPLAY_NAMES = Object.freeze({
    codex: { zh: 'Codex (GPT)', en: 'Codex (GPT)' },
    antigravity: { zh: 'Antigravity (Gemini)', en: 'Antigravity (Gemini)' },
    claude: { zh: 'Claude Code', en: 'Claude Code' },
});

function loadElectronNotification() {
    if (!process.versions?.electron) {
        return null;
    }
    try {
        const electron = require('electron');
        return electron?.Notification ?? null;
    } catch {
        return null;
    }
}

function isEnglishLocale(locale) {
    return typeof locale === 'string' && locale.toLowerCase().startsWith('en');
}

function providerDisplayName(providerId, fallbackLabel, locale) {
    const entry = PROVIDER_DISPLAY_NAMES[providerId];
    if (entry) {
        return isEnglishLocale(locale) ? entry.en : entry.zh;
    }
    if (typeof fallbackLabel === 'string' && fallbackLabel.trim()) {
        return fallbackLabel.trim();
    }
    return LABELS[providerId] ?? providerId ?? 'AI Pet';
}

function normalizeProviderMap(providers) {
    const map = new Map();
    if (!providers) {
        return map;
    }
    if (Array.isArray(providers)) {
        for (const item of providers) {
            if (item && typeof item.id === 'string') {
                map.set(item.id, item);
            }
        }
        return map;
    }
    if (typeof providers === 'object') {
        for (const [id, item] of Object.entries(providers)) {
            if (item && typeof item === 'object') {
                const key = typeof item.id === 'string' ? item.id : id;
                map.set(key, { ...item, id: key });
            }
        }
    }
    return map;
}

function remainingForWindow(provider, durationMins) {
    if (!provider || !Array.isArray(provider.windows)) {
        return null;
    }
    const windows = provider.id === 'antigravity'
        ? provider.windows.filter((w) => /^gemini\b/i.test(w?.label ?? ''))
        : provider.windows;
    const values = windows
        .filter((w) => w?.windowDurationMins === durationMins)
        .map((w) => w.remainingPercent)
        .filter((v) => v !== null && v !== undefined && Number.isFinite(v));
    return values.length ? Math.min(...values) : null;
}

function moodWithThreshold(provider, lowThreshold) {
    if (!provider || provider.status !== 'ok') {
        return 'error';
    }
    const fiveHour = fiveHourRemaining(provider);
    const weekly = remainingForWindow(provider, WEEKLY_MINUTES);
    if (fiveHour === 0 || weekly === 0) {
        return 'depleted';
    }
    const lowest = lowRemaining(provider);
    if (lowest !== null && lowest < lowThreshold) {
        return 'low';
    }
    if (fiveHour === null && weekly === null) {
        const anyRemaining = (provider.windows ?? [])
            .map((w) => w?.remainingPercent)
            .filter((v) => v !== null && v !== undefined && Number.isFinite(v));
        if (anyRemaining.length) {
            const minVal = Math.min(...anyRemaining);
            if (minVal === 0) return 'depleted';
            if (minVal < lowThreshold) return 'low';
        }
    }
    return 'idle';
}

function translate(t, key, params, fallback) {
    if (typeof t === 'function') {
        try {
            const result = t(key, params);
            if (typeof result === 'string' && result.trim() && result !== key) {
                return result;
            }
        } catch {
            // Fall back to built-in localized copy.
        }
    }
    return fallback;
}

export class NotificationManager {
    constructor({
        Notification: NotificationOpt,
        NotificationClass,
        enabled = true,
        locale = 'zh-CN',
        icon = null,
        cooldowns = {},
        now = () => Date.now(),
    } = {}) {
        this._Notification = NotificationOpt ?? NotificationClass ?? loadElectronNotification();
        this._enabled = Boolean(enabled);
        this._locale = typeof locale === 'string' && locale ? locale : 'zh-CN';
        this._icon = icon ?? null;
        this._cooldowns = { ...DEFAULT_COOLDOWNS_MS, ...cooldowns };
        this._now = typeof now === 'function' ? now : () => Date.now();
        this._lastSentAt = new Map();
    }

    isSupported() {
        const Ctor = this._Notification;
        if (typeof Ctor !== 'function') {
            return false;
        }
        if (typeof Ctor.isSupported === 'function') {
            try {
                return Boolean(Ctor.isSupported());
            } catch {
                return false;
            }
        }
        return true;
    }

    setEnabled(enabled) {
        this._enabled = Boolean(enabled);
    }

    isEnabled() {
        return this._enabled;
    }

    setLocale(locale) {
        if (typeof locale === 'string' && locale.trim()) {
            this._locale = locale.trim();
        }
    }

    getLocale() {
        return this._locale;
    }

    clearCooldowns() {
        this._lastSentAt.clear();
    }

    _cooldownFor(type) {
        const value = this._cooldowns[type];
        if (Number.isFinite(value) && value >= 0) {
            return value;
        }
        return DEFAULT_COOLDOWNS_MS.agent_activity;
    }

    _isInCooldown(type, providerId, nowMs) {
        const key = `${type}:${providerId || 'global'}`;
        const last = this._lastSentAt.get(key);
        if (last === undefined) {
            return false;
        }
        return nowMs - last < this._cooldownFor(type);
    }

    _recordSent(type, providerId, nowMs) {
        const key = `${type}:${providerId || 'global'}`;
        this._lastSentAt.set(key, nowMs);
    }

    notify({
        type = 'general',
        providerId = 'global',
        title,
        body,
        silent = false,
        icon = this._icon,
        onClick = null,
    } = {}) {
        if (!this._enabled || !this.isSupported()) {
            return null;
        }
        if (typeof title !== 'string' || !title.trim()) {
            return null;
        }

        const nowMs = this._now();
        if (this._isInCooldown(type, providerId, nowMs)) {
            return null;
        }

        const options = {
            title: title.trim(),
            body: typeof body === 'string' ? body.trim() : '',
            silent: Boolean(silent),
        };
        if (icon) {
            options.icon = icon;
        }

        try {
            const Ctor = this._Notification;
            const instance = new Ctor(options);
            if (typeof onClick === 'function' && typeof instance?.on === 'function') {
                instance.on('click', onClick);
            }
            if (typeof instance?.show === 'function') {
                instance.show();
            }
            this._recordSent(type, providerId, nowMs);
            return instance;
        } catch {
            return null;
        }
    }

    handleQuotaTransition(previousProviders, nextProviders, {
        lowThreshold = LOW_QUOTA_THRESHOLD,
        t,
    } = {}) {
        const sent = [];
        if (!this._enabled || !this.isSupported()) {
            return sent;
        }

        const threshold = Number.isFinite(lowThreshold) ? lowThreshold : LOW_QUOTA_THRESHOLD;
        const prevMap = normalizeProviderMap(previousProviders);
        const nextMap = normalizeProviderMap(nextProviders);
        const en = isEnglishLocale(this._locale);
        const nowSec = this._now() / 1000;

        for (const [id, next] of nextMap.entries()) {
            if (!next) {
                continue;
            }
            const prev = prevMap.get(id) ?? null;
            const name = providerDisplayName(id, next.label, this._locale);
            const nextMood = moodWithThreshold(next, threshold);
            const prevMood = prev ? moodWithThreshold(prev, threshold) : null;

            // 1. Depleted -> Idle recovery
            if (prevMood === 'depleted' && nextMood === 'idle') {
                const title = translate(
                    t,
                    'notify.quotaRecovered.title',
                    { provider: name, id },
                    en ? `${name} Quota Recovered` : `${name} 额度已恢复`,
                );
                const body = translate(
                    t,
                    'notify.quotaRecovered.body',
                    { provider: name, id },
                    en
                        ? `${name} quota is back to normal and ready to use.`
                        : `${name} 额度已从耗尽状态恢复，可以继续使用啦！`,
                );
                const instance = this.notify({ type: 'quota_recovered', providerId: id, title, body });
                if (instance) {
                    sent.push({ type: 'quota_recovered', providerId: id, title, body, instance });
                }
            }

            // 2. Idle -> Low drop
            if (prevMood === 'idle' && nextMood === 'low') {
                const lowest = lowRemaining(next);
                const remaining = lowest !== null ? Math.round(lowest) : Math.round(threshold);
                const title = translate(
                    t,
                    'notify.lowQuota.title',
                    { provider: name, id, remaining, threshold },
                    en ? `${name} Low Quota` : `${name} 额度偏低`,
                );
                const body = translate(
                    t,
                    'notify.lowQuota.body',
                    { provider: name, id, remaining, threshold },
                    en
                        ? `${name} remaining quota dropped to ${remaining}% (below ${threshold}%).`
                        : `${name} 剩余额度仅 ${remaining}%（低于 ${threshold}%），注意控制使用节奏。`,
                );
                const instance = this.notify({ type: 'low_quota', providerId: id, title, body });
                if (instance) {
                    sent.push({ type: 'low_quota', providerId: id, title, body, instance });
                }
            }

            // 3. Urgent Codex reset card expiring within <72h
            const cards = next.resetCards;
            if (cards && Number.isSafeInteger(cards.count) && cards.count > 0) {
                const nearest = cards.nearestExpiresAt;
                const remainingSec = Number.isFinite(nearest) ? nearest - nowSec : null;
                const isUrgent = Boolean(
                    cards.expiringSoon === true ||
                    (remainingSec !== null && remainingSec > 0 && remainingSec <= URGENT_RESET_CARD_WINDOW_SEC),
                );
                if (isUrgent && (remainingSec === null || remainingSec > 0)) {
                    const hoursLeft = remainingSec !== null
                        ? Math.max(1, Math.ceil(remainingSec / 3600))
                        : 72;
                    const title = translate(
                        t,
                        'notify.resetCardExpiring.title',
                        { provider: name, id, count: cards.count, hours: hoursLeft },
                        en ? `${name} Reset Card Expiring Soon` : `${name} 重置卡即将过期`,
                    );
                    const body = translate(
                        t,
                        'notify.resetCardExpiring.body',
                        { provider: name, id, count: cards.count, hours: hoursLeft },
                        en
                            ? `You have ${cards.count} reset card(s); the nearest expires in ~${hoursLeft}h.`
                            : `当前有 ${cards.count} 张额度重置卡，最近一张约 ${hoursLeft} 小时后过期，别忘了使用！`,
                    );
                    const instance = this.notify({
                        type: 'reset_card_expiring',
                        providerId: id,
                        title,
                        body,
                    });
                    if (instance) {
                        sent.push({ type: 'reset_card_expiring', providerId: id, title, body, instance });
                    }
                }
            }
        }

        return sent;
    }

    handleAgentActivity(event, { t } = {}) {
        if (!this._enabled || !this.isSupported() || !event || typeof event !== 'object') {
            return null;
        }

        const activityType = event.type ?? event.state ?? null;
        if (activityType !== 'waiting_approval' && activityType !== 'completed') {
            return null;
        }

        const providerId = event.providerId ?? event.provider ?? event.pet ?? 'agent';
        const name = providerDisplayName(providerId, event.label ?? event.agentName, this._locale);
        const en = isEnglishLocale(this._locale);
        const detail = typeof event.summary === 'string' && event.summary.trim()
            ? event.summary.trim()
            : typeof event.message === 'string' && event.message.trim()
                ? event.message.trim()
                : typeof event.tool === 'string' && event.tool.trim()
                    ? event.tool.trim()
                    : '';

        if (activityType === 'waiting_approval') {
            const title = translate(
                t,
                'notify.agentApproval.title',
                { provider: name, providerId },
                en ? `${name} · Approval Needed` : `${name} · 需要你的权限确认`,
            );
            const fallbackBody = en
                ? (detail ? `Waiting for your approval: ${detail}` : 'The agent is waiting for your permission confirmation.')
                : (detail ? `需要你的权限确认：${detail}` : '需要你的权限确认，请切回终端或编辑器查看。');
            const body = translate(
                t,
                'notify.agentApproval.body',
                { provider: name, providerId, detail },
                fallbackBody,
            );
            const instance = this.notify({
                type: 'waiting_approval',
                providerId,
                title,
                body,
            });
            return instance ? { type: 'waiting_approval', providerId, title, body, instance } : null;
        }

        const title = translate(
            t,
            'notify.agentCompleted.title',
            { provider: name, providerId },
            en ? `${name} · Task Completed` : `${name} · 任务已完成`,
        );
        const fallbackBody = en
            ? (detail ? `Task completed: ${detail}` : 'Your agent task has completed.')
            : (detail ? `任务已完成：${detail}` : '任务已完成，回来查看结果吧！');
        const body = translate(
            t,
            'notify.agentCompleted.body',
            { provider: name, providerId, detail },
            fallbackBody,
        );
        const instance = this.notify({
            type: 'completed',
            providerId,
            title,
            body,
        });
        return instance ? { type: 'completed', providerId, title, body, instance } : null;
    }
}

export default NotificationManager;
