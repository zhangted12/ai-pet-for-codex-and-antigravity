import {percentText, resetText} from '../shared/quotaLogic.js';
import {formatLine, liveCards, visibleEvents} from '../shared/resetLines.js';

const ALLOWED_RESET_URL = /^https:\/\/(?:x\.com|twitter\.com|opentherank\.com)\//;

function createLabel(text, className) {
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    return el;
}

export class QuotaDetails {
    constructor(options = null) {
        const config = typeof options === 'function' ? {confirmReset: options} : (options ?? {});
        this._confirmReset = config.confirmReset ?? null;
        this._openExternal = config.openExternal ?? (url => window.aiPet?.openExternal?.(url));
        this.element = document.createElement('div');
        this.element.className = 'ai-pet-quota-details';
        this._resets = [];
        this._announcements = {};
        this._links = new Map();
        this._cardRow = null;
    }

    updateResets(providers) {
        this._announcements = providers ?? {};
        this.tick();
    }

    render(providers) {
        this.element.replaceChildren();
        this._links.clear();
        this._cardRow = null;
        this._resets = [];

        for (const provider of providers ?? []) {
            const title = provider.planType ? `${provider.label} · ${provider.planType}` : provider.label;
            this.element.appendChild(createLabel(title, 'ai-pet-quota-heading'));

            if (provider.id === 'codex' && provider.resetCards?.count) {
                const text = createLabel('', 'ai-pet-quota-window');
                this._cardRow = {el: text, cards: provider.resetCards};
                this.element.appendChild(text);
            }

            const linksEl = document.createElement('div');
            linksEl.className = 'ai-pet-quota-links';
            this._links.set(provider.id, {el: linksEl, signature: null});
            this.element.appendChild(linksEl);

            const windows = Array.isArray(provider.windows) ? provider.windows : [];
            if (provider.status !== 'ok' || !windows.length) {
                const message = provider.status === 'ok'
                    ? 'No quota windows reported'
                    : (provider.error ?? provider.status);
                this.element.appendChild(createLabel(message, 'ai-pet-quota-muted'));
            }

            for (const win of windows) {
                const duration = win.windowDurationMins;
                const durationText = provider.id === 'codex' && duration !== null && duration !== undefined
                    ? ` (${duration % 60 ? `${duration}m` : `${duration / 60}h`})`
                    : '';
                const remaining = win.remainingPercent;
                const usage = remaining === null || remaining === undefined
                    ? 'Percentage unavailable'
                    : `${percentText(remaining)} left`;
                this.element.appendChild(createLabel(`${win.label}${durationText} · ${usage}`, 'ai-pet-quota-window'));

                if (remaining !== null && remaining !== undefined) {
                    const track = document.createElement('div');
                    track.className = 'ai-pet-quota-track';
                    const fill = document.createElement('div');
                    fill.className = 'ai-pet-quota-fill';
                    const ratio = Math.max(0, Math.min(1, remaining / 100));
                    fill.style.transform = `scaleX(${ratio})`;
                    track.appendChild(fill);
                    this.element.appendChild(track);
                }

                const resetEl = createLabel('', 'ai-pet-quota-muted');
                this._resets.push([resetEl, win.resetsAt ?? null]);
                this.element.appendChild(resetEl);
            }
        }
        this.tick();
    }

    tick(nowMs = Date.now()) {
        const now = nowMs / 1000;
        if (this._cardRow) {
            const {el, cards} = this._cardRow;
            const live = liveCards(cards, now);
            el.hidden = !live;
            if (live) {
                const urgent = live.soon.length > 0;
                const expiry = live.date
                    ? `\n最早到期（北京）${live.date}\n剩余 ${live.countdown}`
                    : ' · 到期时间未知';
                el.textContent = `重置卡 × ${live.count}${urgent ? ' · 即将到期' : ''}${expiry}`;
                el.classList.toggle('is-urgent', urgent);
            }
        }

        for (const [el, resetsAt] of this._resets)
            el.textContent = `个人周期 · ${resetText(resetsAt, now)}`;

        for (const [id, entry] of this._links) {
            const state = this._announcements[id];
            const rows = visibleEvents(state, nowMs);
            const active = rows.some(e => e.manual);
            const source = !state
                ? '等待采集'
                : !state.source_status?.sources?.length
                    ? '离线'
                    : state.source_status?.errors?.length
                        ? '部分信源不可用'
                        : '';
            const items = rows.map(e => {
                const scope = ['paid', 'paid_users'].includes(e.scope) ? '付费档 · ' : '';
                if (e.manual) {
                    return {
                        tone: 'manual',
                        title: formatLine('手动已确认非定期重置 · 剩余{countdown}', {at: e.expires}, nowMs),
                    };
                }
                if (e.phase === 'upcoming_7d') {
                    return {
                        url: e.url,
                        tone: 'upcoming',
                        title: formatLine(`公共 · ${scope}预计 {date} 重置 · 还剩{countdown} ↗`, e, nowMs),
                    };
                }
                const signal = e.stage === 'planned'
                    ? '预告到期'
                    : e.stage === 'confirmed'
                        ? '信源已确认重置'
                        : e.rollingOut
                            ? '正在发放'
                            : '疑似重置';
                return {
                    url: e.url,
                    tone: 'pending',
                    title: `公共 · ${scope}${signal} · 请核对 ↗`,
                };
            });
            if (source || !items.length)
                items.push({title: `公共 · ${source || '暂无重置公告'}`});

            const signature = JSON.stringify({
                items,
                active,
                hasConfirm: Boolean(this._confirmReset),
            });
            if (signature === entry.signature)
                continue;
            entry.signature = signature;
            entry.el.replaceChildren();

            for (const {title, url, tone} of items) {
                const text = createLabel(title, 'ai-pet-quota-muted');
                if (tone)
                    text.classList.add(`is-reset-${tone}`);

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
            }

            if (this._confirmReset) {
                const controls = document.createElement('div');
                controls.className = 'ai-pet-reset-controls';

                const product = id === 'codex' ? 'Codex' : 'Gemini';
                const confirmBtn = document.createElement('button');
                confirmBtn.type = 'button';
                confirmBtn.className = 'ai-pet-confirm-btn';
                confirmBtn.textContent = `${active ? '再次' : ''}确认 ${product} 官方非定期重置`;
                confirmBtn.addEventListener('click', () => this._confirmReset(id, false));
                controls.appendChild(confirmBtn);

                if (active) {
                    const undoBtn = document.createElement('button');
                    undoBtn.type = 'button';
                    undoBtn.className = 'ai-pet-undo-btn';
                    undoBtn.textContent = '撤销';
                    undoBtn.addEventListener('click', () => this._confirmReset(id, true));
                    controls.appendChild(undoBtn);
                }

                entry.el.appendChild(controls);
            }
        }
    }

    destroy() {
        this.element.replaceChildren();
        this._links.clear();
        this._resets = [];
        this._cardRow = null;
    }
}
