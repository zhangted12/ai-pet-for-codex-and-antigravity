import { DEFAULT_LOW_QUOTA_THRESHOLD, PROVIDER_META } from '../shared/constants.js';
import { formatCountdown, resolveLocale, t } from '../shared/i18n.js';
import { fiveHourRemaining, percentText, resetText, weeklyRemaining } from '../shared/quotaLogic.js';
import { formatLine, liveCards, visibleEvents } from '../shared/resetLines.js';

const ALLOWED_RESET_URL = /^https:\/\/(?:x\.com|twitter\.com|opentherank\.com)\//;
const WORKING_ACTIVITIES = new Set(['thinking', 'coding', 'testing']);
const VISIBLE_ACTIVITIES = new Set([
    'thinking',
    'coding',
    'testing',
    'waiting_approval',
    'completed',
    'error',
]);

function createLabel(text, className) {
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    return el;
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}

function formatRate(rate) {
    if (!Number.isFinite(rate))
        return '0';
    return rate >= 10 ? String(Math.round(rate)) : String(Math.round(rate * 10) / 10);
}

function extractSparklinePoints(burnRate) {
    if (!burnRate || typeof burnRate !== 'object')
        return [];
    if (Array.isArray(burnRate.samples) && burnRate.samples.length > 0) {
        return burnRate.samples
            .map(item => (typeof item === 'number' ? item : item?.remaining))
            .filter(val => Number.isFinite(val))
            .map(val => clamp(val, 0, 100));
    }
    if (Array.isArray(burnRate.sparkline) && burnRate.sparkline.length > 0) {
        return burnRate.sparkline
            .filter(val => Number.isFinite(val))
            .map(val => clamp(val, 0, 100));
    }
    return [];
}

function normalizeActivityMap(statesMap) {
    const out = new Map();
    if (!statesMap)
        return out;
    if (statesMap instanceof Map) {
        for (const [k, v] of statesMap.entries()) {
            if (typeof k === 'string' && v && typeof v === 'object')
                out.set(k.toLowerCase(), v);
        }
        return out;
    }
    if (typeof statesMap === 'object') {
        for (const [k, v] of Object.entries(statesMap)) {
            if (typeof k === 'string' && v && typeof v === 'object')
                out.set(k.toLowerCase(), v);
        }
    }
    return out;
}

export class QuotaDetails {
    constructor(options = null) {
        const config = typeof options === 'function' ? { confirmReset: options } : (options ?? {});
        this._confirmReset = config.confirmReset ?? null;
        this._openExternal = config.openExternal ?? (url => window.aiPet?.openExternal?.(url));
        this._loginProvider = config.loginProvider ?? (id => window.aiPet?.loginProvider?.(id));
        this._refreshNow = config.refreshNow ?? (() => window.aiPet?.refreshNow?.());
        this._locale = resolveLocale(config.locale ?? 'auto');
        this._timeZone = config.timeZone ?? 'auto';
        this._lowThreshold = Number.isFinite(config.lowQuotaThreshold)
            ? config.lowQuotaThreshold
            : DEFAULT_LOW_QUOTA_THRESHOLD;

        this.element = document.createElement('div');
        this.element.className = 'ai-pet-quota-details';

        this._lastProviders = [];
        this._resets = [];
        this._announcements = {};
        this._links = new Map();
        this._activityBadges = new Map();
        this._activities = new Map();
        this._cardRow = null;
    }

    setLocale(locale) {
        const resolved = resolveLocale(locale ?? 'auto');
        if (resolved === this._locale)
            return;
        this._locale = resolved;
        if (this._lastProviders.length)
            this.render(this._lastProviders);
        else
            this.tick();
    }

    setTimeZone(timeZone) {
        const next = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : 'auto';
        if (next === this._timeZone)
            return;
        this._timeZone = next;
        this.tick();
    }

    setLowQuotaThreshold(threshold) {
        if (!Number.isFinite(threshold))
            return;
        const clamped = clamp(Math.round(threshold), 5, 50);
        if (clamped === this._lowThreshold)
            return;
        this._lowThreshold = clamped;
        if (this._lastProviders.length)
            this.render(this._lastProviders);
    }

    updateResets(providers) {
        this._announcements = providers ?? {};
        this.tick();
    }

    updateActivities(statesMap) {
        this._activities = normalizeActivityMap(statesMap);
        this._syncActivityBadges();
    }

    _isEn() {
        return this._locale === 'en-US';
    }

    _syncActivityBadges() {
        for (const [providerId, badgeEl] of this._activityBadges.entries()) {
            const entry = this._activities.get(providerId);
            const state = entry?.state;
            if (!state || !VISIBLE_ACTIVITIES.has(state)) {
                badgeEl.hidden = true;
                badgeEl.textContent = '';
                badgeEl.className = 'ai-pet-activity-pill';
                badgeEl.removeAttribute('title');
                continue;
            }
            badgeEl.hidden = false;
            badgeEl.textContent = t(`activity.${state}`, {}, this._locale);
            const stateClass = WORKING_ACTIVITIES.has(state)
                ? 'is-working'
                : state === 'waiting_approval'
                    ? 'is-approval'
                    : state === 'completed'
                        ? 'is-completed'
                        : 'is-error';
            badgeEl.className = `ai-pet-activity-pill ${stateClass}`;
            const tip = [entry.task, entry.detail].filter(Boolean).join(' · ');
            if (tip)
                badgeEl.title = tip;
            else
                badgeEl.removeAttribute('title');
        }
    }

    _renderBurnRate(burnRate) {
        if (!burnRate || typeof burnRate !== 'object')
            return null;

        const points = extractSparklinePoints(burnRate);
        const rate = Number.isFinite(burnRate.ratePerHour) ? burnRate.ratePerHour : null;
        const etaSeconds = Number.isFinite(burnRate.etaSeconds) ? burnRate.etaSeconds : null;
        const willDeplete = Boolean(burnRate.willDepleteBeforeReset);

        if (rate === null && points.length < 2)
            return null;

        const row = document.createElement('div');
        row.className = `ai-pet-burn-row${willDeplete ? ' is-warning' : ''}`;

        const meta = document.createElement('div');
        meta.className = 'ai-pet-burn-meta';

        const rateLine = document.createElement('div');
        rateLine.className = 'ai-pet-burn-rate';
        if (rate !== null && rate > 0) {
            rateLine.textContent = `${t('burn.title', {}, this._locale)} · ${t('burn.ratePerHour', { rate: formatRate(rate) }, this._locale)}`;
        } else if (points.length >= 2) {
            rateLine.textContent = `${t('burn.title', {}, this._locale)} · ${t('burn.stable', {}, this._locale)}`;
        } else {
            rateLine.textContent = `${t('burn.title', {}, this._locale)} · ${t('burn.noHistory', {}, this._locale)}`;
        }
        meta.appendChild(rateLine);

        const subLine = document.createElement('div');
        subLine.className = 'ai-pet-burn-sub';

        if (willDeplete) {
            const warnBadge = document.createElement('span');
            warnBadge.className = 'ai-pet-burn-badge is-warning';
            warnBadge.textContent = t('burn.willDeplete', {}, this._locale);
            subLine.appendChild(warnBadge);
        }

        if (etaSeconds !== null && etaSeconds > 0) {
            const etaSpan = document.createElement('span');
            etaSpan.className = 'ai-pet-burn-eta';
            const mins = Math.max(1, Math.ceil(etaSeconds / 60));
            etaSpan.textContent = t('burn.eta', { countdown: formatCountdown(mins, this._locale) }, this._locale);
            subLine.appendChild(etaSpan);
        } else if (!willDeplete && rate !== null && points.length >= 2) {
            const safeSpan = document.createElement('span');
            safeSpan.className = 'ai-pet-burn-eta is-safe';
            safeSpan.textContent = t('burn.etaSafe', {}, this._locale);
            subLine.appendChild(safeSpan);
        }

        if (subLine.childNodes.length > 0)
            meta.appendChild(subLine);

        row.appendChild(meta);

        return row;
    }

    render(providers) {
        this._lastProviders = Array.isArray(providers) ? providers : [];
        this.element.replaceChildren();
        this._links.clear();
        this._activityBadges.clear();
        this._cardRow = null;
        this._resets = [];

        const isEn = this._isEn();

        for (const provider of this._lastProviders) {
            if (!provider)
                continue;

            const headingRow = document.createElement('div');
            headingRow.className = 'ai-pet-quota-heading-row';

            const title = provider.planType ? `${provider.label} · ${provider.planType}` : provider.label;
            const headingEl = createLabel(title, 'ai-pet-quota-heading');
            headingRow.appendChild(headingEl);

            const activityBadge = document.createElement('span');
            activityBadge.className = 'ai-pet-activity-pill';
            activityBadge.hidden = true;
            this._activityBadges.set(provider.id, activityBadge);
            headingRow.appendChild(activityBadge);

            this.element.appendChild(headingRow);

            if (provider.id === 'codex' && provider.resetCards?.count) {
                const text = createLabel('', 'ai-pet-quota-window');
                this._cardRow = { el: text, cards: provider.resetCards };
                this.element.appendChild(text);
            }

            const supportsResets = Boolean(PROVIDER_META[provider.id]?.supportsResets) ||
                visibleEvents(this._announcements[provider.id]).length > 0;
            if (supportsResets) {
                const linksEl = document.createElement('div');
                linksEl.className = 'ai-pet-quota-links';
                this._links.set(provider.id, { el: linksEl, signature: null });
                this.element.appendChild(linksEl);
            }

            const rawWindows = Array.isArray(provider.windows) ? provider.windows : [];
            let windows = rawWindows;
            if (provider.id === 'antigravity' && rawWindows.length > 0) {
                const gemini = rawWindows.filter(w => /^gemini\b/i.test(w?.label ?? ''));
                windows = gemini.length
                    ? gemini
                    : rawWindows.filter(w => !/claude/i.test(w?.label ?? ''));
            }

            if (provider.webSession && !windows.length) {
                const badgeRow = document.createElement('div');
                badgeRow.className = 'ai-pet-quota-summary-pills';
                const badge = document.createElement('span');
                badge.className = 'ai-pet-quota-pill';
                badge.textContent = isEn
                    ? `✅ ${provider.label} Web Signed In`
                    : `✅ 已连接 ${provider.label} 网页端账号`;
                badgeRow.appendChild(badge);
                this.element.appendChild(badgeRow);

                this.element.appendChild(createLabel(
                    isEn
                        ? 'Web session active (exact 5h/weekly % requires official CLI; reset announcements & quick launch active).'
                        : '网页登录态已就绪（网页端暂不开放精确 5小时/每周百分比，已开启社区重置公告与一键直达）。',
                    'ai-pet-quota-muted',
                ));

                const actionRow = document.createElement('div');
                actionRow.className = 'ai-pet-quota-login-row';
                const openWinBtn = document.createElement('button');
                openWinBtn.type = 'button';
                openWinBtn.className = 'ai-pet-panel-btn ai-pet-login-btn';
                openWinBtn.textContent = isEn
                    ? `🌐 Open ${provider.label} Window`
                    : `🌐 打开 ${provider.label} 窗口`;
                openWinBtn.addEventListener('click', () => {
                    void this._loginProvider?.(provider.id);
                });
                actionRow.appendChild(openWinBtn);
                this.element.appendChild(actionRow);
            } else if (provider.status !== 'ok' || !windows.length) {
                const message = provider.status === 'ok'
                    ? t('quota.noData', {}, this._locale)
                    : (provider.error || t(`quota.${provider.status === 'error' ? 'error' : 'unavailable'}`, {}, this._locale));
                this.element.appendChild(createLabel(message, 'ai-pet-quota-muted'));

                if (provider.status !== 'ok' && ['codex', 'antigravity', 'claude', 'copilot'].includes(provider.id)) {
                    const actionRow = document.createElement('div');
                    actionRow.className = 'ai-pet-quota-login-row';

                    const loginBtn = document.createElement('button');
                    loginBtn.type = 'button';
                    loginBtn.className = 'ai-pet-confirm-btn ai-pet-login-btn';
                    const defaultLabel = isEn
                        ? `🔑 Sign in ${provider.label}`
                        : `🔑 登录 ${provider.label} 账号`;
                    loginBtn.textContent = defaultLabel;
                    loginBtn.addEventListener('click', async () => {
                        loginBtn.disabled = true;
                        loginBtn.textContent = isEn ? 'Opening sign-in…' : '正在打开登录窗口…';
                        try {
                            const res = await this._loginProvider?.(provider.id);
                            if (res && res.ok === false) {
                                loginBtn.textContent = res.error || defaultLabel;
                            }
                        } catch (err) {
                            console.error('[quotaView] loginProvider failed:', err);
                        } finally {
                            setTimeout(() => {
                                loginBtn.disabled = false;
                                loginBtn.textContent = defaultLabel;
                            }, 1800);
                        }
                    });
                    actionRow.appendChild(loginBtn);

                    const retryBtn = document.createElement('button');
                    retryBtn.type = 'button';
                    retryBtn.className = 'ai-pet-panel-btn';
                    retryBtn.textContent = isEn ? '↻' : '🔄';
                    retryBtn.title = isEn ? 'Refresh quota' : '刷新额度';
                    retryBtn.addEventListener('click', () => {
                        void this._refreshNow?.();
                    });
                    actionRow.appendChild(retryBtn);

                    this.element.appendChild(actionRow);
                }
            } else {
                const fiveH = fiveHourRemaining(provider);
                const weekH = weeklyRemaining(provider);
                if (fiveH !== null || weekH !== null) {
                    const pillRow = document.createElement('div');
                    pillRow.className = 'ai-pet-quota-summary-pills';
                    if (fiveH !== null) {
                        const p5 = document.createElement('span');
                        p5.className = `ai-pet-quota-pill${fiveH <= 0 ? ' is-depleted' : fiveH < this._lowThreshold ? ' is-low' : ''}`;
                        p5.textContent = isEn
                            ? `⏱ 5h: ${percentText(fiveH)}`
                            : `⏱ 5小时: ${percentText(fiveH)}`;
                        pillRow.appendChild(p5);
                    }
                    if (weekH !== null) {
                        const pw = document.createElement('span');
                        pw.className = `ai-pet-quota-pill${weekH <= 0 ? ' is-depleted' : weekH < this._lowThreshold ? ' is-low' : ''}`;
                        pw.textContent = isEn
                            ? `📅 Weekly: ${percentText(weekH)}`
                            : `📅 每周: ${percentText(weekH)}`;
                        pillRow.appendChild(pw);
                    }
                    this.element.appendChild(pillRow);
                }
            }

            for (const win of windows) {
                const duration = win.windowDurationMins;
                const durationText = provider.id === 'codex' && duration !== null && duration !== undefined
                    ? ` (${duration % 60 ? `${duration}m` : `${duration / 60}h`})`
                    : '';
                const remaining = win.remainingPercent;
                const usage = remaining === null || remaining === undefined
                    ? (isEn ? 'Percentage unavailable' : '百分比暂不可用')
                    : t('quota.remaining', { percent: percentText(remaining) }, this._locale);
                this.element.appendChild(createLabel(`${win.label}${durationText} · ${usage}`, 'ai-pet-quota-window'));

                if (remaining !== null && remaining !== undefined) {
                    const track = document.createElement('div');
                    track.className = 'ai-pet-quota-track';
                    const fill = document.createElement('div');
                    fill.className = 'ai-pet-quota-fill';
                    if (remaining <= 0)
                        fill.classList.add('is-depleted');
                    else if (remaining < this._lowThreshold)
                        fill.classList.add('is-low');
                    const ratio = clamp(remaining / 100, 0, 1);
                    fill.style.transform = `scaleX(${ratio})`;
                    track.appendChild(fill);
                    this.element.appendChild(track);
                }

                const resetEl = createLabel('', 'ai-pet-quota-muted');
                this._resets.push([resetEl, win.resetsAt ?? null]);
                this.element.appendChild(resetEl);
            }

            if (provider.status === 'ok' && provider.burnRate) {
                const burnEl = this._renderBurnRate(provider.burnRate);
                if (burnEl)
                    this.element.appendChild(burnEl);
            }
        }

        this._syncActivityBadges();
        this.tick();
    }

    tick() {
        const now = Date.now() / 1000;
        const isEn = this._isEn();

        if (this._cardRow) {
            const { el, cards } = this._cardRow;
            const live = liveCards(cards, now, { locale: this._locale, timeZone: this._timeZone });
            el.hidden = !live;
            if (live) {
                const urgent = live.soon.length > 0;
                const tzLabel = live.timeZoneShort || live.timeZone;
                if (isEn) {
                    const expiry = live.date
                        ? `\nNext expiry (${tzLabel}) ${live.date}\n${live.countdown} left`
                        : ' · Expiry unknown';
                    el.textContent = `Reset Cards × ${live.count}${urgent ? ' · Expiring Soon' : ''}${expiry}`;
                } else {
                    const expiry = live.date
                        ? `\n最早到期（${tzLabel}）${live.date}\n剩余 ${live.countdown}`
                        : ' · 到期时间未知';
                    el.textContent = `重置卡 × ${live.count}${urgent ? ' · 即将到期' : ''}${expiry}`;
                }
                el.classList.toggle('is-urgent', urgent);
            }
        }

        const cyclePrefix = isEn ? 'Personal · ' : '个人周期 · ';
        for (const [el, resetsAt] of this._resets)
            el.textContent = `${cyclePrefix}${resetText(resetsAt, now, this._locale)}`;

        for (const [id, entry] of this._links) {
            const state = this._announcements[id];
            const rows = visibleEvents(state);
            const source = !state
                ? (isEn ? 'Waiting for feed' : '等待采集')
                : !state.source_status?.sources?.length
                    ? (isEn ? 'Offline' : '离线')
                    : state.source_status?.errors?.length
                        ? (isEn ? 'Some sources unavailable' : '部分信源不可用')
                        : '';
            const items = rows.map(e => {
                const scope = ['paid', 'paid_users'].includes(e.scope)
                    ? (isEn ? 'Paid · ' : '付费档 · ')
                    : '';
                let line;
                if (isEn) {
                    line = e.stage === 'planned' ? 'Forecast due · verify' : 'Reset signal · unconfirmed';
                    if (e.rollingOut)
                        line = 'Rolling out · unconfirmed';
                    if (e.phase === 'upcoming_7d')
                        line = 'Expected {date} · {countdown} left';
                    if (e.phase === 'just_reset_24h')
                        line = 'Confirmed reset · {time_ago}';
                    if (e.manual)
                        return { url: e.url, highlighted: true, title: 'Official reset (confirmed) ↗' };
                    return {
                        url: e.url,
                        highlighted: e.phase !== 'pending',
                        pendingId: e.phase === 'pending' ? e.id : null,
                        title: `Public · ${scope}${formatLine(line, e, now * 1000, this._locale)} ↗`,
                    };
                }

                line = e.stage === 'planned' ? '预告到期，待核实' : '重置信号待确认';
                if (e.rollingOut)
                    line = '正在发放 · 待确认';
                if (e.phase === 'upcoming_7d')
                    line = '预计 {date} 重置 · 还剩{countdown}';
                if (e.phase === 'just_reset_24h')
                    line = '已确认重置 · {time_ago}刚发布';
                if (e.manual)
                    return { url: e.url, highlighted: true, title: '官方非定期重置（手动确认） ↗' };
                return {
                    url: e.url,
                    highlighted: e.phase !== 'pending',
                    pendingId: e.phase === 'pending' ? e.id : null,
                    title: `公共 · ${scope}${formatLine(line, e, now * 1000, this._locale)} ↗`,
                };
            });

            if (source || !items.length) {
                const emptyText = source || (isEn ? 'No reset announcements' : '暂无重置公告');
                items.push({ title: `${isEn ? 'Public · ' : '公共 · '}${emptyText}` });
            }

            const signature = JSON.stringify({ locale: this._locale, items });
            if (signature === entry.signature)
                continue;
            entry.signature = signature;
            entry.el.replaceChildren();

            for (const { title, url, highlighted, pendingId } of items) {
                const text = createLabel(title, 'ai-pet-quota-muted');
                if (highlighted)
                    text.classList.add('is-highlighted');

                if (!url) {
                    entry.el.appendChild(text);
                    continue;
                }

                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'ai-pet-quota-link-btn';
                button.appendChild(text);
                button.addEventListener('click', () => {
                    if (ALLOWED_RESET_URL.test(url))
                        this._openExternal?.(url);
                });
                entry.el.appendChild(button);

                if (pendingId && this._confirmReset) {
                    const confirmBtn = document.createElement('button');
                    confirmBtn.type = 'button';
                    confirmBtn.className = 'ai-pet-confirm-btn';
                    const name = PROVIDER_META[id]?.shortLabel ?? (id === 'codex' ? 'Codex' : 'Gemini');
                    confirmBtn.textContent = isEn
                        ? `${t('quota.confirmReset', {}, this._locale)} (${name})`
                        : `我已重置 · 确认 ${name} 官方非定期重置`;
                    confirmBtn.addEventListener('click', () => this._confirmReset(id, pendingId));
                    entry.el.appendChild(confirmBtn);
                }
            }
        }
    }

    destroy() {
        this.element.replaceChildren();
        this._links.clear();
        this._activityBadges.clear();
        this._activities.clear();
        this._resets = [];
        this._lastProviders = [];
        this._cardRow = null;
    }
}
