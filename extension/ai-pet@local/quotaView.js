import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import {formatLine, liveCards, visibleEvents} from './resetLines.js';
import Pango from 'gi://Pango';
import St from 'gi://St';

function percentText(value) {
    return value === null ? '—' : `${Math.round(value)}%`;
}

function resetText(resetsAt, now) {
    if (resetsAt === null)
        return 'Reset time unavailable';
    const minutes = Math.ceil((resetsAt - now) / 60);
    if (minutes <= 0)
        return 'Reset due';
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes / 60) % 24;
    if (days)
        return `Resets in ${days}d ${hours}h`;
    if (hours)
        return `Resets in ${hours}h ${minutes % 60}m`;
    return `Resets in ${minutes}m`;
}

const FIVE_HOUR_MINUTES = 300;
const WEEKLY_MINUTES = 10080;
const LOW_QUOTA_THRESHOLD = 25;

function lowest(windows) {
    const values = windows.map(window => window.remainingPercent).filter(value => value !== null);
    return values.length ? Math.min(...values) : null;
}

function geminiWindows(provider) {
    return provider.windows.filter(window => /^gemini\b/i.test(window.label));
}

function remainingForDuration(provider, duration) {
    const windows = provider.id === 'antigravity' ? geminiWindows(provider) : provider.windows;
    return lowest(windows.filter(window => window.windowDurationMins === duration));
}

export function fiveHourRemaining(provider) {
    return remainingForDuration(provider, FIVE_HOUR_MINUTES);
}

export function lowRemaining(provider) {
    const values = [fiveHourRemaining(provider), remainingForDuration(provider, WEEKLY_MINUTES)]
        .filter(value => value !== null);
    return values.length ? Math.min(...values) : null;
}

export function quotaCardProvider(provider) {
    return provider.id === 'codex'
        ? {...provider, label: 'GPT'}
        : {...provider, label: 'Gemini', windows: geminiWindows(provider)};
}

const RED = '#ff626b';
const YELLOW = '#f6d32d';

function dots(state) {
    const rows = visibleEvents(state);
    const dot = (phase, color) => rows.some(e => e.phase === phase)
        ? ` <span foreground="${color}">●</span>` : '';
    return dot('pending', RED) + dot('upcoming_7d', YELLOW);
}

export function summary([codex, antigravity], announcements) {
    const gpt = fiveHourRemaining(codex);
    const gemini = fiveHourRemaining(antigravity);
    return `GPT ${percentText(gpt)}${dots(announcements.codex)}  ·  Gemini ${percentText(gemini)}${dots(announcements.antigravity)}`;
}

export function petMood(provider) {
    if (provider.status !== 'ok')
        return 'error';
    const fiveHour = fiveHourRemaining(provider);
    const weekly = remainingForDuration(provider, WEEKLY_MINUTES);
    if (fiveHour === 0 || weekly === 0)
        return 'depleted';
    if ((fiveHour !== null && fiveHour < LOW_QUOTA_THRESHOLD) ||
        (weekly !== null && weekly < LOW_QUOTA_THRESHOLD))
        return 'low';
    return 'idle';
}

function label(text, styleClass) {
    const actor = new St.Label({
        text, style_class: styleClass, x_expand: true,
        opacity: styleClass === 'ai-pet-quota-muted' ? 184 : 255,
    });
    actor.clutter_text.set_line_wrap(true);
    actor.clutter_text.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR);
    actor.clutter_text.set_ellipsize(Pango.EllipsizeMode.NONE);
    return actor;
}

export class QuotaDetails {
    constructor(confirmReset = null) {
        this._confirmReset = confirmReset;
        this.actor = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style_class: 'ai-pet-quota-details',
            x_expand: true,
        });
        this._resets = [];
        this._announcements = {};
        this._links = new Map();
    }

    updateResets(providers) {
        this._announcements = providers;
        this.tick();
    }

    render(providers) {
        this.actor.destroy_all_children();
        this._links.clear();
        this._cardRow = null;
        this._resets = [];

        for (const provider of providers) {
            const title = provider.planType ? `${provider.label} · ${provider.planType}` : provider.label;
            this.actor.add_child(label(title, 'ai-pet-quota-heading'));
            if (provider.id === 'codex' && provider.resetCards?.count) {
                const text = label('', 'ai-pet-quota-window');
                this._cardRow = {text, cards: provider.resetCards};
                this.actor.add_child(text);
            }
            const links = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
            this._links.set(provider.id, links);
            this.actor.add_child(links);
            if (provider.status !== 'ok' || !provider.windows.length) {
                const message = provider.status === 'ok' ? 'No quota windows reported' : provider.error;
                this.actor.add_child(label(message ?? provider.status, 'ai-pet-quota-muted'));
            }

            for (const window of provider.windows) {
                const duration = window.windowDurationMins;
                const durationText = provider.id === 'codex' && duration !== null
                    ? ` (${duration % 60 ? `${duration}m` : `${duration / 60}h`})`
                    : '';
                const remaining = window.remainingPercent;
                const usage = remaining === null ? 'Percentage unavailable' : `${percentText(remaining)} left`;
                this.actor.add_child(label(`${window.label}${durationText} · ${usage}`, 'ai-pet-quota-window'));
                if (remaining !== null) {
                    const track = new St.Widget({
                        style_class: 'ai-pet-quota-track',
                        x_expand: true,
                        layout_manager: new Clutter.BinLayout(),
                    });
                    const fill = new St.Widget({
                        style_class: 'ai-pet-quota-fill',
                        scale_x: remaining / 100,
                    });
                    track.add_child(fill);
                    this.actor.add_child(track);
                }
                const reset = label('', 'ai-pet-quota-muted');
                this._resets.push([reset, window.resetsAt]);
                this.actor.add_child(reset);
            }
        }
        this.tick();
    }

    tick() {
        const now = Date.now() / 1000;
        if (this._cardRow) {
            const {text, cards} = this._cardRow;
            const live = liveCards(cards, now);
            text.visible = Boolean(live);
            if (live) {
                const urgent = live.soon.length > 0;
                const expiry = live.date ? `\n最早到期（北京）${live.date}\n剩余 ${live.countdown}` : ' · 到期时间未知';
                text.set_text(`重置卡 × ${live.count}${urgent ? ' · 即将到期' : ''}${expiry}`);
                text.style = urgent ? 'color: #ffb454; font-weight: bold;' : null;
            }
        }
        for (const [labelActor, resetsAt] of this._resets)
            labelActor.set_text(`个人周期 · ${resetText(resetsAt, now)}`);
        for (const [id, links] of this._links) {
            const state = this._announcements[id];
            const rows = visibleEvents(state);
            const source = !state ? '等待采集' : !state.source_status.sources.length ? '离线' :
                state.source_status.errors.length ? '部分信源不可用' : '';
            const items = rows.map(e => {
                const scope = ['paid', 'paid_users'].includes(e.scope) ? '付费档 · ' : '';
                if (e.manual)
                    return {color: '#62a0ea', title: formatLine('手动已确认非定期重置 · 剩余{countdown}', {at: e.expires})};
                if (e.phase === 'upcoming_7d')
                    return {url: e.url, color: YELLOW,
                        title: formatLine(`公共 · ${scope}预计 {date} 重置 · 还剩{countdown} ↗`, e)};
                const signal = e.stage === 'planned' ? '预告到期' : e.stage === 'confirmed' ? '信源已确认重置' :
                    e.rollingOut ? '正在发放' : '疑似重置';
                return {url: e.url, color: RED, title: `公共 · ${scope}${signal} · 请核对 ↗`};
            });
            if (source || !items.length)
                items.push({title: `公共 · ${source || '暂无重置公告'}`});
            const signature = JSON.stringify(items);
            if (signature === links.signature)
                continue;
            links.signature = signature;
            links.destroy_all_children();
            for (const {title, url, color} of items) {
                const text = label(title, 'ai-pet-quota-muted');
                if (color)
                    text.style = `color: ${color}; font-weight: bold;`;
                if (!url) {
                    links.add_child(text);
                    continue;
                }
                const button = new St.Button({child: text, can_focus: true, x_expand: true});
                button.connect('clicked', () => {
                    if (/^https:\/\/(?:x\.com|twitter\.com|opentherank\.com)\//.test(url))
                        Gio.AppInfo.launch_default_for_uri(url, null);
                });
                links.add_child(button);
            }
            if (this._confirmReset) {
                const active = rows.some(e => e.manual);
                const controls = new St.BoxLayout();
                const product = id === 'codex' ? 'Codex' : 'Gemini';
                const confirm = new St.Button({label: `${active ? '再次' : ''}确认 ${product} 官方非定期重置`,
                    style_class: 'button', can_focus: true, x_expand: true});
                confirm.connect('clicked', () => this._confirmReset(id, false));
                controls.add_child(confirm);
                if (active) {
                    const undo = new St.Button({label: '撤销', style_class: 'button', can_focus: true});
                    undo.connect('clicked', () => this._confirmReset(id, true));
                    controls.add_child(undo);
                }
                links.add_child(controls);
            }
        }
    }
}
