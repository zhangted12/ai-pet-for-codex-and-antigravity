import { PROVIDER_META } from '../shared/constants.js';
import { resolveLocale } from '../shared/i18n.js';

const STYLE_ELEMENT_ID = 'ai-pet-chat-drawer-styles';

const PET_AVATARS = Object.freeze({
    codex: '🐉',
    antigravity: '🐱',
    claude: '🦊',
    cursor: '🦉',
    copilot: '🐕',
});

const QUICK_CHIPS = Object.freeze([
    { id: 'quota', zh: '📊 汇报额度', en: '📊 Quota Report' },
    { id: 'praise', zh: '✨ 夸夸我', en: '✨ Cheer Me Up' },
    { id: 'joke', zh: '🤣 程序员笑话', en: '🤣 Dev Joke' },
    { id: 'fortune', zh: '🔮 今日代码运势', en: '🔮 Code Fortune' },
    { id: 'brainstorm', zh: '🧠 帮我想思路', en: '🧠 Brainstorm' },
    { id: 'system', zh: '💻 电脑状态', en: '💻 PC Status' },
]);

const API_PRESETS = Object.freeze([
    {
        id: 'ollama',
        zh: 'Ollama 本地 (qwen2.5:7b)',
        en: 'Ollama Local (qwen2.5:7b)',
        mode: 'openai-compatible',
        baseUrl: 'http://127.0.0.1:11434/v1',
        model: 'qwen2.5:7b',
        clearKey: true,
    },
    {
        id: 'deepseek',
        zh: 'DeepSeek API',
        en: 'DeepSeek API',
        mode: 'openai-compatible',
        baseUrl: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        clearKey: false,
    },
    {
        id: 'openai',
        zh: 'OpenAI API',
        en: 'OpenAI API',
        mode: 'openai-compatible',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        clearKey: false,
    },
]);

const DEFAULT_CHAT_CONFIG = Object.freeze({
    mode: 'local-persona',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b',
    apiKey: '',
    hasApiKey: false,
});

const CHAT_FALLBACK_CSS = `
:where(.ai-pet-chat-view) {
    --chat-pet-accent: var(--ai-pet-accent, #c3b9f5);
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    gap: 8px;
    color: #f6f5f4;
    font-size: 12.5px;
    overflow: hidden;
}
:where(.ai-pet-chat-view) :where(input, textarea, .ai-pet-chat-bubble-text) {
    user-select: text;
    -webkit-user-select: text;
}
:where(.ai-pet-chat-header) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    flex-wrap: wrap;
    padding-bottom: 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    flex-shrink: 0;
}
:where(.ai-pet-chat-identity) {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex-wrap: wrap;
}
:where(.ai-pet-chat-pet-pill) {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 700;
    color: #ffffff;
    background: color-mix(in srgb, var(--chat-pet-accent) 20%, rgba(255, 255, 255, 0.06));
    border: 1px solid color-mix(in srgb, var(--chat-pet-accent) 55%, rgba(255, 255, 255, 0.16));
    white-space: nowrap;
}
:where(.ai-pet-chat-pet-dot) {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    background: var(--chat-pet-accent);
    box-shadow: 0 0 6px var(--chat-pet-accent);
    flex-shrink: 0;
}
:where(.ai-pet-chat-mode-badge) {
    display: inline-flex;
    align-items: center;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 600;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.16);
    color: rgba(246, 245, 244, 0.86);
    white-space: nowrap;
}
:where(.ai-pet-chat-mode-badge.is-llm) {
    background: color-mix(in srgb, var(--ai-pet-accent, #62a0ea) 22%, rgba(255, 255, 255, 0.04));
    border-color: color-mix(in srgb, var(--ai-pet-accent, #62a0ea) 60%, transparent);
    color: #d9eeff;
}
:where(.ai-pet-chat-header-actions) {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
}
:where(.ai-pet-chat-hdr-btn) {
    padding: 3px 8px;
    font-size: 11px;
    border-radius: 7px;
}
:where(.ai-pet-chat-hdr-btn.is-active) {
    border-color: var(--chat-pet-accent);
    background: color-mix(in srgb, var(--chat-pet-accent) 24%, rgba(255, 255, 255, 0.06));
}
:where(.ai-pet-chat-config) {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 11px;
    border-radius: 11px;
    background: rgba(12, 13, 22, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.14);
    flex-shrink: 0;
}
:where(.ai-pet-chat-config.is-hidden) {
    display: none;
}
:where(.ai-pet-chat-mode-group) {
    display: flex;
    flex-direction: column;
    gap: 5px;
}
:where(.ai-pet-chat-radio-opt) {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 5px 8px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.03);
    cursor: pointer;
    font-size: 11.5px;
    transition: border-color 120ms ease, background-color 120ms ease;
}
:where(.ai-pet-chat-radio-opt.is-selected) {
    border-color: color-mix(in srgb, var(--chat-pet-accent) 60%, transparent);
    background: color-mix(in srgb, var(--chat-pet-accent) 14%, rgba(255, 255, 255, 0.03));
}
:where(.ai-pet-chat-radio-opt input) {
    margin: 0;
    accent-color: var(--chat-pet-accent);
    cursor: pointer;
}
:where(.ai-pet-chat-presets) {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    align-items: center;
}
:where(.ai-pet-chat-preset-btn) {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.06);
    color: #ecebf0;
    border-radius: 999px;
    padding: 3px 8px;
    font-size: 10.5px;
    font-family: inherit;
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease;
}
:where(.ai-pet-chat-preset-btn:hover) {
    background: color-mix(in srgb, var(--chat-pet-accent) 22%, rgba(255, 255, 255, 0.08));
    border-color: var(--chat-pet-accent);
}
:where(.ai-pet-chat-config-fields) {
    display: flex;
    flex-direction: column;
    gap: 6px;
    transition: opacity 150ms ease;
}
:where(.ai-pet-chat-config-fields.is-dimmed) {
    opacity: 0.56;
}
:where(.ai-pet-chat-field) {
    display: flex;
    flex-direction: column;
    gap: 3px;
}
:where(.ai-pet-chat-field-label) {
    font-size: 10.5px;
    color: rgba(246, 245, 244, 0.72);
    font-weight: 600;
}
:where(.ai-pet-chat-key-wrap) {
    display: flex;
    align-items: center;
    gap: 5px;
}
:where(.ai-pet-chat-key-wrap input) {
    flex: 1 1 auto;
    min-width: 0;
}
:where(.ai-pet-chat-key-toggle) {
    flex-shrink: 0;
    padding: 4px 7px;
    font-size: 11px;
}
:where(.ai-pet-chat-config-footer) {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-top: 2px;
}
:where(.ai-pet-chat-toast) {
    font-size: 11px;
    font-weight: 600;
    color: #98f5a1;
    opacity: 0;
    transition: opacity 160ms ease;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
:where(.ai-pet-chat-toast.is-visible) {
    opacity: 1;
}
:where(.ai-pet-chat-toast.is-error) {
    color: #ffaaa1;
}
:where(.ai-pet-chat-messages) {
    flex: 1 1 auto;
    min-height: 120px;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
    gap: 9px;
    padding: 4px 4px 6px 2px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.22) transparent;
}
:where(.ai-pet-chat-messages::-webkit-scrollbar) {
    width: 5px;
}
:where(.ai-pet-chat-messages::-webkit-scrollbar-thumb) {
    background: rgba(255, 255, 255, 0.22);
    border-radius: 99px;
}
:where(.ai-pet-chat-empty) {
    margin: auto 0;
    padding: 16px 12px;
    text-align: center;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.035);
    border: 1px dashed rgba(255, 255, 255, 0.14);
    color: rgba(246, 245, 244, 0.78);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
}
:where(.ai-pet-chat-empty-emoji) {
    font-size: 26px;
    line-height: 1.1;
}
:where(.ai-pet-chat-empty-title) {
    font-weight: 700;
    font-size: 12.5px;
    color: #ffffff;
}
:where(.ai-pet-chat-empty-sub) {
    font-size: 11.5px;
    color: rgba(246, 245, 244, 0.66);
    line-height: 1.45;
}
:where(.ai-pet-chat-msg) {
    display: flex;
    flex-direction: column;
    max-width: 88%;
    gap: 3px;
}
:where(.ai-pet-chat-msg.is-user) {
    align-self: flex-end;
    align-items: flex-end;
}
:where(.ai-pet-chat-msg.is-pet) {
    align-self: flex-start;
    align-items: flex-start;
}
:where(.ai-pet-chat-bubble) {
    padding: 7px 11px;
    border-radius: 12px;
    line-height: 1.45;
    word-break: break-word;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    font-size: 12.5px;
}
:where(.ai-pet-chat-msg.is-user) :where(.ai-pet-chat-bubble) {
    background: color-mix(in srgb, var(--chat-pet-accent) 32%, rgba(45, 58, 96, 0.85));
    border: 1px solid color-mix(in srgb, var(--chat-pet-accent) 55%, rgba(255, 255, 255, 0.18));
    color: #ffffff;
    border-bottom-right-radius: 4px;
}
:where(.ai-pet-chat-msg.is-pet) :where(.ai-pet-chat-bubble) {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid color-mix(in srgb, var(--chat-pet-accent) 55%, rgba(255, 255, 255, 0.14));
    border-left: 3px solid var(--chat-pet-accent);
    color: #f6f5f4;
    border-bottom-left-radius: 4px;
}
:where(.ai-pet-chat-msg.is-error) :where(.ai-pet-chat-bubble) {
    border-color: rgba(246, 97, 81, 0.55);
    border-left-color: #f66151;
    background: rgba(246, 97, 81, 0.12);
    color: #ffd0ca;
}
:where(.ai-pet-chat-msg-meta) {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 10px;
    color: rgba(246, 245, 244, 0.55);
    padding: 0 3px;
}
:where(.ai-pet-chat-source-badge) {
    display: inline-flex;
    align-items: center;
    padding: 0 5px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 600;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: rgba(246, 245, 244, 0.78);
}
:where(.ai-pet-chat-typing-dots) {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin-left: 4px;
    vertical-align: middle;
}
:where(.ai-pet-chat-typing-dots span) {
    width: 4px;
    height: 4px;
    border-radius: 999px;
    background: var(--chat-pet-accent);
    animation: ai-pet-chat-dot 1.1s infinite ease-in-out;
}
:where(.ai-pet-chat-typing-dots span:nth-child(2)) {
    animation-delay: 0.18s;
}
:where(.ai-pet-chat-typing-dots span:nth-child(3)) {
    animation-delay: 0.36s;
}
@keyframes ai-pet-chat-dot {
    0%, 80%, 100% { opacity: 0.3; transform: translateY(0); }
    40% { opacity: 1; transform: translateY(-2px); }
}
:where(.ai-pet-chat-chips) {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    flex-shrink: 0;
}
:where(.ai-pet-chat-chip) {
    appearance: none;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.055);
    color: #f0eff4;
    border-radius: 999px;
    padding: 3px 9px;
    font-size: 11px;
    font-family: inherit;
    cursor: pointer;
    transition: background-color 120ms ease, border-color 120ms ease, transform 100ms ease;
    white-space: nowrap;
}
:where(.ai-pet-chat-chip:hover:not(:disabled)) {
    background: color-mix(in srgb, var(--chat-pet-accent) 22%, rgba(255, 255, 255, 0.08));
    border-color: color-mix(in srgb, var(--chat-pet-accent) 65%, transparent);
    transform: translateY(-1px);
}
:where(.ai-pet-chat-chip:disabled) {
    opacity: 0.45;
    cursor: default;
}
:where(.ai-pet-chat-input-bar) {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    padding-top: 2px;
}
:where(.ai-pet-chat-input) {
    flex: 1 1 auto;
    min-width: 0;
    padding: 7px 10px;
    font-size: 12.5px;
}
:where(.ai-pet-chat-send-btn) {
    flex-shrink: 0;
    padding: 7px 13px;
    font-weight: 600;
    font-size: 12px;
}
`;

function ensureStyles() {
    if (typeof document === 'undefined' || !document.head)
        return;
    if (document.getElementById(STYLE_ELEMENT_ID))
        return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = CHAT_FALLBACK_CSS;
    document.head.insertBefore(style, document.head.firstChild);
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined && text !== null)
        node.textContent = text;
    return node;
}

function normalizePetId(petId) {
    if (typeof petId === 'string' && Object.hasOwn(PROVIDER_META, petId))
        return petId;
    return 'codex';
}

function formatTime(rawTs, locale) {
    if (rawTs === undefined || rawTs === null)
        return '';
    const ms = typeof rawTs === 'number'
        ? (rawTs < 1e12 ? rawTs * 1000 : rawTs)
        : Date.parse(String(rawTs));
    if (!Number.isFinite(ms))
        return '';
    try {
        return new Intl.DateTimeFormat(locale, {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        }).format(ms);
    } catch {
        const d = new Date(ms);
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
}

function normalizeMessage(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const rawRole = String(raw.role ?? raw.sender ?? '').toLowerCase();
    const role = rawRole === 'user' ? 'user' : 'assistant';
    const text = String(raw.text ?? raw.content ?? raw.message ?? '').trim();
    if (!text)
        return null;
    const timestamp = raw.timestamp ?? raw.ts ?? raw.createdAt ?? Date.now();
    const source = raw.source ?? raw.mode ?? raw.model ?? (role === 'assistant' ? 'local-persona' : '');
    const isError = Boolean(raw.isError || raw.error);
    return {
        id: raw.id ?? `${role}-${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
        role,
        text,
        timestamp,
        source: String(source || ''),
        model: raw.model ? String(raw.model) : '',
        isError,
    };
}

function normalizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const mode = src.mode === 'openai-compatible' ? 'openai-compatible' : 'local-persona';
    return {
        mode,
        baseUrl: typeof src.baseUrl === 'string' && src.baseUrl.trim()
            ? src.baseUrl.trim()
            : DEFAULT_CHAT_CONFIG.baseUrl,
        model: typeof src.model === 'string' && src.model.trim()
            ? src.model.trim()
            : DEFAULT_CHAT_CONFIG.model,
        apiKey: typeof src.apiKey === 'string' ? src.apiKey : '',
        hasApiKey: Boolean(src.hasApiKey || (typeof src.apiKey === 'string' && src.apiKey.trim().length > 0)),
    };
}

function extractChatState(res, petId) {
    const root = res?.state && typeof res.state === 'object' ? res.state : res;
    if (!root || typeof root !== 'object')
        return { config: null, messages: null };

    const rawConfig = root.config ?? root.chatConfig ?? root.llmConfig ?? null;
    let rawMessages = null;
    if (Array.isArray(root.messages)) {
        rawMessages = root.messages;
    } else if (Array.isArray(root.history)) {
        rawMessages = root.history;
    } else if (root.histories && Array.isArray(root.histories[petId])) {
        rawMessages = root.histories[petId];
    } else if (root.byPet && Array.isArray(root.byPet[petId])) {
        rawMessages = root.byPet[petId];
    }

    return {
        config: rawConfig ? normalizeConfig(rawConfig) : null,
        messages: rawMessages ? rawMessages.map(normalizeMessage).filter(Boolean) : null,
    };
}

export class ChatDrawer {
    constructor({ api, petId = 'codex', locale = 'zh-CN', onPetReply = () => {} } = {}) {
        ensureStyles();

        this._api = api ?? {};
        this._petId = normalizePetId(petId);
        this._locale = resolveLocale(locale);
        this._onPetReply = typeof onPetReply === 'function' ? onPetReply : () => {};

        this._config = { ...DEFAULT_CHAT_CONFIG };
        this._messages = [];
        this._configOpen = false;
        this._sending = false;
        this._savingConfig = false;
        this._clearing = false;
        this._destroyed = false;
        this._apiKeyTouched = false;
        this._showApiKey = false;
        this._requestSeq = 0;
        this._timers = new Set();

        this.element = el('div', 'ai-pet-chat-view');
        this.element.setAttribute('data-pet-id', this._petId);

        this._petDotEl = null;
        this._petPillTextEl = null;
        this._modeBadgeEl = null;
        this._configToggleBtn = null;
        this._clearBtn = null;
        this._configDrawerEl = null;
        this._radioLocalEl = null;
        this._radioLlmEl = null;
        this._radioLocalWrap = null;
        this._radioLlmWrap = null;
        this._fieldsWrapEl = null;
        this._baseUrlInput = null;
        this._modelInput = null;
        this._apiKeyInput = null;
        this._apiKeyEyeBtn = null;
        this._saveConfigBtn = null;
        this._toastEl = null;
        this._messagesEl = null;
        this._chipsEl = null;
        this._inputEl = null;
        this._sendBtn = null;

        this._buildDOM();
        this._syncTheme();
        this._renderAll();
        void this.refresh();
    }

    _isEn() {
        return this._locale === 'en-US';
    }

    _L(zh, en) {
        return this._isEn() ? en : zh;
    }

    _meta() {
        return PROVIDER_META[this._petId] ?? PROVIDER_META.codex;
    }

    _petDisplayName() {
        const meta = this._meta();
        return this._isEn() ? meta.petNameEn : meta.petName;
    }

    _schedule(fn, ms) {
        const id = setTimeout(() => {
            this._timers.delete(id);
            if (!this._destroyed)
                fn();
        }, ms);
        this._timers.add(id);
        return id;
    }

    _syncTheme() {
        const meta = this._meta();
        this.element.style.setProperty('--chat-pet-accent', meta.accent);
        this.element.setAttribute('data-pet-id', this._petId);
    }

    _buildDOM() {
        this.element.replaceChildren();

        // 1. Top bar
        const header = el('div', 'ai-pet-chat-header');
        const identity = el('div', 'ai-pet-chat-identity');

        const petPill = el('div', 'ai-pet-chat-pet-pill');
        this._petDotEl = el('span', 'ai-pet-chat-pet-dot');
        this._petPillTextEl = el('span', 'ai-pet-chat-pet-name');
        petPill.appendChild(this._petDotEl);
        petPill.appendChild(this._petPillTextEl);

        this._modeBadgeEl = el('span', 'ai-pet-chat-mode-badge');

        identity.appendChild(petPill);
        identity.appendChild(this._modeBadgeEl);

        const actions = el('div', 'ai-pet-chat-header-actions');

        this._configToggleBtn = el('button', 'ai-pet-panel-btn ai-pet-chat-hdr-btn');
        this._configToggleBtn.type = 'button';
        this._configToggleBtn.addEventListener('click', () => {
            this._configOpen = !this._configOpen;
            this._renderConfigDrawerState();
        });

        this._clearBtn = el('button', 'ai-pet-panel-btn ai-pet-chat-hdr-btn');
        this._clearBtn.type = 'button';
        this._clearBtn.addEventListener('click', () => void this._handleClearHistory());

        actions.appendChild(this._configToggleBtn);
        actions.appendChild(this._clearBtn);

        header.appendChild(identity);
        header.appendChild(actions);

        // 2. Collapsible LLM API Config Drawer
        this._configDrawerEl = el('div', 'ai-pet-chat-config is-hidden');

        const modeGroup = el('div', 'ai-pet-chat-mode-group');
        const radioName = `ai-pet-chat-mode-${Math.random().toString(36).slice(2, 8)}`;

        this._radioLocalWrap = el('label', 'ai-pet-chat-radio-opt');
        this._radioLocalEl = document.createElement('input');
        this._radioLocalEl.type = 'radio';
        this._radioLocalEl.name = radioName;
        this._radioLocalEl.value = 'local-persona';
        this._radioLocalLabel = el('span');
        this._radioLocalWrap.appendChild(this._radioLocalEl);
        this._radioLocalWrap.appendChild(this._radioLocalLabel);

        this._radioLlmWrap = el('label', 'ai-pet-chat-radio-opt');
        this._radioLlmEl = document.createElement('input');
        this._radioLlmEl.type = 'radio';
        this._radioLlmEl.name = radioName;
        this._radioLlmEl.value = 'openai-compatible';
        this._radioLlmLabel = el('span');
        this._radioLlmWrap.appendChild(this._radioLlmEl);
        this._radioLlmWrap.appendChild(this._radioLlmLabel);

        const onModeChange = () => {
            const nextMode = this._radioLlmEl.checked ? 'openai-compatible' : 'local-persona';
            this._config.mode = nextMode;
            this._syncModeSelectionUI();
        };
        this._radioLocalEl.addEventListener('change', onModeChange);
        this._radioLlmEl.addEventListener('change', onModeChange);

        modeGroup.appendChild(this._radioLocalWrap);
        modeGroup.appendChild(this._radioLlmWrap);
        this._configDrawerEl.appendChild(modeGroup);

        // Quick 1-click presets
        this._presetsEl = el('div', 'ai-pet-chat-presets');
        this._configDrawerEl.appendChild(this._presetsEl);

        // Inputs
        this._fieldsWrapEl = el('div', 'ai-pet-chat-config-fields');

        const baseUrlField = el('label', 'ai-pet-chat-field');
        this._baseUrlLabelEl = el('span', 'ai-pet-chat-field-label');
        this._baseUrlInput = document.createElement('input');
        this._baseUrlInput.type = 'text';
        this._baseUrlInput.className = 'ai-pet-text-input';
        this._baseUrlInput.placeholder = 'http://127.0.0.1:11434/v1';
        this._stopKeyPropagation(this._baseUrlInput);
        baseUrlField.appendChild(this._baseUrlLabelEl);
        baseUrlField.appendChild(this._baseUrlInput);

        const modelField = el('label', 'ai-pet-chat-field');
        this._modelLabelEl = el('span', 'ai-pet-chat-field-label');
        this._modelInput = document.createElement('input');
        this._modelInput.type = 'text';
        this._modelInput.className = 'ai-pet-text-input';
        this._modelInput.placeholder = 'qwen2.5:7b';
        this._stopKeyPropagation(this._modelInput);
        modelField.appendChild(this._modelLabelEl);
        modelField.appendChild(this._modelInput);

        const keyField = el('label', 'ai-pet-chat-field');
        this._apiKeyLabelEl = el('span', 'ai-pet-chat-field-label');
        const keyWrap = el('div', 'ai-pet-chat-key-wrap');
        this._apiKeyInput = document.createElement('input');
        this._apiKeyInput.type = 'password';
        this._apiKeyInput.className = 'ai-pet-text-input';
        this._apiKeyInput.autocomplete = 'off';
        this._stopKeyPropagation(this._apiKeyInput);
        this._apiKeyInput.addEventListener('input', () => {
            this._apiKeyTouched = true;
        });

        this._apiKeyEyeBtn = el('button', 'ai-pet-panel-btn ai-pet-chat-key-toggle', '👁');
        this._apiKeyEyeBtn.type = 'button';
        this._apiKeyEyeBtn.addEventListener('click', () => {
            this._showApiKey = !this._showApiKey;
            this._apiKeyInput.type = this._showApiKey ? 'text' : 'password';
            this._apiKeyEyeBtn.textContent = this._showApiKey ? '🙈' : '👁';
        });

        keyWrap.appendChild(this._apiKeyInput);
        keyWrap.appendChild(this._apiKeyEyeBtn);
        keyField.appendChild(this._apiKeyLabelEl);
        keyField.appendChild(keyWrap);

        this._fieldsWrapEl.appendChild(baseUrlField);
        this._fieldsWrapEl.appendChild(modelField);
        this._fieldsWrapEl.appendChild(keyField);
        this._configDrawerEl.appendChild(this._fieldsWrapEl);

        // Save row + toast
        const configFooter = el('div', 'ai-pet-chat-config-footer');
        this._saveConfigBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary');
        this._saveConfigBtn.type = 'button';
        this._saveConfigBtn.addEventListener('click', () => void this._handleSaveConfig());

        this._toastEl = el('span', 'ai-pet-chat-toast');
        this._toastEl.setAttribute('role', 'status');

        configFooter.appendChild(this._saveConfigBtn);
        configFooter.appendChild(this._toastEl);
        this._configDrawerEl.appendChild(configFooter);

        // 3. Message list
        this._messagesEl = el('div', 'ai-pet-chat-messages');
        this._messagesEl.setAttribute('role', 'log');
        this._messagesEl.setAttribute('aria-live', 'polite');

        // 4. Quick Prompt Chips
        this._chipsEl = el('div', 'ai-pet-chat-chips');

        // 5. Input bar
        const inputBar = el('div', 'ai-pet-chat-input-bar');
        const snapBtn = el('button', 'ai-pet-panel-btn', '📸');
        snapBtn.type = 'button';
        snapBtn.title = this._L('截屏问桌宠', 'Capture screen & ask pet');
        snapBtn.addEventListener('click', async () => {
            if (this._sending) return;
            try {
                const snap = await this._api?.captureScreen?.();
                if (snap?.ok && snap.dataUrl) {
                    const prompt = this._inputEl.value.trim() || this._L('帮我看看这张屏幕截图', 'Please check this screenshot');
                    this._inputEl.value = '';
                    void this._sendMessage(prompt, { imageDataUrl: snap.dataUrl });
                }
            } catch (err) {
                console.error('[chatDrawer] screen capture failed:', err);
            }
        });
        this._inputEl = document.createElement('input');
        this._inputEl.type = 'text';
        this._inputEl.className = 'ai-pet-text-input ai-pet-chat-input';
        this._inputEl.autocomplete = 'off';
        this._inputEl.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                void this._handleSendFromInput();
            }
        });

        this._sendBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary ai-pet-chat-send-btn');
        this._sendBtn.type = 'button';
        this._sendBtn.addEventListener('click', () => void this._handleSendFromInput());

        inputBar.appendChild(snapBtn);
        inputBar.appendChild(this._inputEl);
        inputBar.appendChild(this._sendBtn);

        this.element.appendChild(header);
        this.element.appendChild(this._configDrawerEl);
        this.element.appendChild(this._messagesEl);
        this.element.appendChild(this._chipsEl);
        this.element.appendChild(inputBar);
    }

    _stopKeyPropagation(inputEl) {
        inputEl.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.isComposing) {
                e.preventDefault();
                void this._handleSaveConfig();
            }
        });
    }

    _renderAll() {
        this._renderHeader();
        this._renderConfigControls();
        this._renderConfigDrawerState();
        this._renderMessages();
        this._renderChips();
        this._renderInputBar();
    }

    _renderHeader() {
        const meta = this._meta();
        const avatar = PET_AVATARS[this._petId] ?? '✨';
        this._petPillTextEl.textContent = `${avatar} ${this._petDisplayName()} · ${meta.label}`;

        const isLlm = this._config.mode === 'openai-compatible';
        this._modeBadgeEl.textContent = isLlm
            ? this._L('API 大模型', 'LLM API')
            : this._L('本地拟人', 'Local Persona');
        this._modeBadgeEl.classList.toggle('is-llm', isLlm);

        this._configToggleBtn.textContent = this._L('⚙ API 配置', '⚙ API Config');
        this._clearBtn.textContent = this._clearing
            ? this._L('清空中…', 'Clearing…')
            : this._L('清空记录', 'Clear');
        this._clearBtn.disabled = this._clearing || this._sending;
    }

    _renderConfigDrawerState() {
        this._configDrawerEl.classList.toggle('is-hidden', !this._configOpen);
        this._configToggleBtn.classList.toggle('is-active', this._configOpen);
        this._configToggleBtn.setAttribute('aria-expanded', String(this._configOpen));
    }

    _renderConfigControls() {
        this._radioLocalLabel.textContent = this._L(
            '本地拟人对话（零配置免费）',
            'Local Persona Chat (Zero-Config Free)',
        );
        this._radioLlmLabel.textContent = this._L(
            '自定义 AI 大模型 API (OpenAI / Ollama / DeepSeek)',
            'Custom LLM API (OpenAI / Ollama / DeepSeek)',
        );

        this._presetsEl.replaceChildren();
        for (const preset of API_PRESETS) {
            const btn = el('button', 'ai-pet-chat-preset-btn', this._L(preset.zh, preset.en));
            btn.type = 'button';
            btn.addEventListener('click', () => {
                this._config.mode = preset.mode;
                this._baseUrlInput.value = preset.baseUrl;
                this._modelInput.value = preset.model;
                if (preset.clearKey) {
                    this._apiKeyInput.value = '';
                    this._apiKeyTouched = true;
                }
                this._syncModeSelectionUI();
                this._showToast(this._L(`已填充 ${preset.zh}，点击保存生效`, `Filled ${preset.en} — click Save`), false);
            });
            this._presetsEl.appendChild(btn);
        }

        this._baseUrlLabelEl.textContent = this._L('Base URL（兼容 OpenAI /v1）', 'Base URL (OpenAI /v1 compatible)');
        this._modelLabelEl.textContent = this._L('模型名称 (Model)', 'Model Name');
        this._apiKeyLabelEl.textContent = this._L('API Key（Ollama 本地可留空）', 'API Key (Optional for local Ollama)');

        this._baseUrlInput.value = this._config.baseUrl ?? DEFAULT_CHAT_CONFIG.baseUrl;
        this._modelInput.value = this._config.model ?? DEFAULT_CHAT_CONFIG.model;
        if (!this._apiKeyTouched) {
            this._apiKeyInput.value = this._config.apiKey || '';
        }
        this._apiKeyInput.placeholder = this._config.hasApiKey && !this._apiKeyInput.value
            ? this._L('已保存密钥（输入新值可替换）', 'Key saved (type to replace)')
            : this._L('sk-...（本地 Ollama 可留空）', 'sk-... (leave empty for Ollama)');

        this._saveConfigBtn.textContent = this._savingConfig
            ? this._L('保存中…', 'Saving…')
            : this._L('保存配置', 'Save Config');
        this._saveConfigBtn.disabled = this._savingConfig;

        this._syncModeSelectionUI();
    }

    _syncModeSelectionUI() {
        const isLlm = this._config.mode === 'openai-compatible';
        this._radioLocalEl.checked = !isLlm;
        this._radioLlmEl.checked = isLlm;
        this._radioLocalWrap.classList.toggle('is-selected', !isLlm);
        this._radioLlmWrap.classList.toggle('is-selected', isLlm);
        this._fieldsWrapEl.classList.toggle('is-dimmed', !isLlm);
    }

    _showToast(message, isError = false) {
        if (!this._toastEl)
            return;
        this._toastEl.textContent = message;
        this._toastEl.classList.toggle('is-error', Boolean(isError));
        this._toastEl.classList.add('is-visible');
        this._schedule(() => {
            if (this._toastEl && this._toastEl.textContent === message) {
                this._toastEl.classList.remove('is-visible');
            }
        }, 2400);
    }

    _formatSourceBadge(msg) {
        const src = String(msg.source || '').toLowerCase();
        if (src === 'openai-compatible' || src === 'llm' || src === 'api' || src === 'openai') {
            return msg.model ? `API · ${msg.model}` : this._L('API 大模型', 'LLM API');
        }
        if (src === 'local-persona' || src === 'local' || src === 'persona' || !src) {
            return this._L('本地拟人', 'Local');
        }
        return msg.source;
    }

    _renderMessages() {
        if (!this._messagesEl)
            return;
        this._messagesEl.replaceChildren();

        const petName = this._petDisplayName();
        const avatar = PET_AVATARS[this._petId] ?? '✨';

        if (!this._messages.length && !this._sending) {
            const empty = el('div', 'ai-pet-chat-empty');
            empty.appendChild(el('div', 'ai-pet-chat-empty-emoji', avatar));
            empty.appendChild(el('div', 'ai-pet-chat-empty-title',
                this._L(`和 ${petName} 聊聊吧！`, `Chat with ${petName}!`)));
            empty.appendChild(el('div', 'ai-pet-chat-empty-sub',
                this._L('点击下方快捷话题，或者直接输入任何问题～',
                    'Tap a quick chip below or type anything to start!')));
            this._messagesEl.appendChild(empty);
            return;
        }

        for (const msg of this._messages) {
            const isUser = msg.role === 'user';
            const row = el('div', `ai-pet-chat-msg ${isUser ? 'is-user' : 'is-pet'}${msg.isError ? ' is-error' : ''}`);

            const bubble = el('div', 'ai-pet-chat-bubble');
            const textSpan = el('span', 'ai-pet-chat-bubble-text', msg.text);
            bubble.appendChild(textSpan);
            row.appendChild(bubble);

            const metaRow = el('div', 'ai-pet-chat-msg-meta');
            if (!isUser) {
                metaRow.appendChild(el('span', '', `${avatar} ${petName}`));
                const badge = el('span', 'ai-pet-chat-source-badge', this._formatSourceBadge(msg));
                metaRow.appendChild(badge);
            }
            const timeStr = formatTime(msg.timestamp, this._locale);
            if (timeStr)
                metaRow.appendChild(el('span', '', timeStr));

            row.appendChild(metaRow);
            this._messagesEl.appendChild(row);
        }

        if (this._sending) {
            const typingRow = el('div', 'ai-pet-chat-msg is-pet is-typing');
            const bubble = el('div', 'ai-pet-chat-bubble');
            bubble.appendChild(document.createTextNode(this._L('正在思考…', 'Thinking…')));
            const dots = el('span', 'ai-pet-chat-typing-dots');
            dots.appendChild(el('span'));
            dots.appendChild(el('span'));
            dots.appendChild(el('span'));
            bubble.appendChild(dots);
            typingRow.appendChild(bubble);
            this._messagesEl.appendChild(typingRow);
        }

        this._scrollToBottom();
    }

    _scrollToBottom() {
        if (!this._messagesEl)
            return;
        this._messagesEl.scrollTop = this._messagesEl.scrollHeight;
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
                if (this._messagesEl)
                    this._messagesEl.scrollTop = this._messagesEl.scrollHeight;
            });
        }
    }

    _renderChips() {
        if (!this._chipsEl)
            return;
        this._chipsEl.replaceChildren();
        for (const chip of QUICK_CHIPS) {
            const label = this._L(chip.zh, chip.en);
            const btn = el('button', 'ai-pet-chat-chip', label);
            btn.type = 'button';
            btn.disabled = this._sending;
            btn.addEventListener('click', () => {
                void this._sendMessage(label);
            });
            this._chipsEl.appendChild(btn);
        }
    }

    _renderInputBar() {
        const petName = this._petDisplayName();
        this._inputEl.placeholder = this._L(
            `对 ${petName} 说点什么… (Enter 发送)`,
            `Say something to ${petName}… (Enter to send)`,
        );
        this._inputEl.disabled = this._sending;
        this._sendBtn.textContent = this._sending
            ? this._L('发送中', 'Sending')
            : this._L('发送', 'Send');
        this._sendBtn.disabled = this._sending;
    }

    async _handleSaveConfig() {
        if (this._savingConfig)
            return;

        const mode = this._radioLlmEl.checked ? 'openai-compatible' : 'local-persona';
        const baseUrl = this._baseUrlInput.value.trim() || DEFAULT_CHAT_CONFIG.baseUrl;
        const model = this._modelInput.value.trim() || DEFAULT_CHAT_CONFIG.model;
        const rawKey = this._apiKeyInput.value.trim();

        const patch = { mode, baseUrl, model };
        if (this._apiKeyTouched || rawKey.length > 0 || !this._config.hasApiKey) {
            patch.apiKey = rawKey;
        }

        this._savingConfig = true;
        this._renderConfigControls();

        try {
            const res = await this._api?.updateChatConfig?.(patch);
            if (res && res.ok === false) {
                throw new Error(res.error || this._L('保存失败', 'Failed to save'));
            }
            const nextCfg = res?.config ? normalizeConfig(res.config) : normalizeConfig({ ...this._config, ...patch });
            this._config = nextCfg;
            this._apiKeyTouched = false;
            this._renderHeader();
            this._renderConfigControls();
            this._showToast(this._L('✓ 配置已保存！', '✓ Config saved!'), false);
        } catch (err) {
            this._showToast(
                `${this._L('✕ 保存失败：', '✕ Save failed: ')}${err?.message || String(err)}`,
                true,
            );
        } finally {
            this._savingConfig = false;
            if (!this._destroyed)
                this._renderConfigControls();
        }
    }

    async _handleClearHistory() {
        if (this._clearing || this._sending)
            return;
        this._clearing = true;
        this._renderHeader();
        const targetPet = this._petId;
        try {
            await this._api?.clearChatHistory?.(targetPet);
            if (targetPet === this._petId && !this._destroyed) {
                this._messages = [];
                this._renderMessages();
            }
        } catch (err) {
            console.error('[chatDrawer] clearChatHistory failed:', err);
        } finally {
            this._clearing = false;
            if (!this._destroyed)
                this._renderHeader();
        }
    }

    async _handleSendFromInput() {
        const text = this._inputEl.value.trim();
        if (!text || this._sending)
            return;
        this._inputEl.value = '';
        await this._sendMessage(text);
        if (!this._destroyed)
            this._inputEl.focus();
    }

    sendExternalPrompt(text, options = {}) {
        void this._sendMessage(text, options);
    }

    async _sendMessage(rawText, options = {}) {
        const text = String(rawText ?? '').trim();
        const imageDataUrl = options?.imageDataUrl ?? null;
        const taskMode = options?.taskMode ?? null;
        if ((!text && !imageDataUrl) || this._sending || this._destroyed)
            return;

        const displayText = text || this._L('帮我看看这张截图', 'Check this screenshot');
        const requestPetId = this._petId;
        const seq = ++this._requestSeq;

        this._messages.push({
            id: `user-${Date.now()}-${seq}`,
            role: 'user',
            text: displayText,
            timestamp: Date.now(),
            source: '',
            model: '',
            isError: false,
        });

        this._sending = true;
        this._renderHeader();
        this._renderMessages();
        this._renderChips();
        this._renderInputBar();

        let replyText = '';
        try {
            if (typeof this._api?.sendChatMessage === 'function') {
                const res = await this._api.sendChatMessage({
                    petId: requestPetId,
                    text: displayText,
                    locale: this._locale,
                    imageDataUrl,
                    taskMode,
                });

                if (this._destroyed || seq !== this._requestSeq || requestPetId !== this._petId)
                    return;

                const extracted = extractChatState(res, requestPetId);
                if (extracted.config)
                    this._config = extracted.config;

                if (extracted.messages && extracted.messages.length > 0) {
                    this._messages = extracted.messages;
                    const lastPetMsg = [...this._messages].reverse().find(m => m.role !== 'user');
                    replyText = lastPetMsg?.text ?? '';
                } else {
                    const replyObj = typeof res?.reply === 'object' && res.reply !== null
                        ? res.reply
                        : (typeof res?.message === 'object' && res.message !== null ? res.message : null);

                    const textFromRes = typeof res?.reply === 'string'
                        ? res.reply
                        : (replyObj?.text ?? replyObj?.content ?? res?.text ?? res?.error ?? '');

                    const fallbackMsg = textFromRes || this._L('收到啦！稍等我整理一下思绪～', 'Got it! Give me a second~');
                    const petMessage = normalizeMessage({
                        role: 'assistant',
                        text: fallbackMsg,
                        timestamp: replyObj?.timestamp ?? Date.now(),
                        source: replyObj?.source ?? res?.source ?? res?.mode ?? this._config.mode,
                        model: replyObj?.model ?? res?.model ?? this._config.model,
                        isError: res?.ok === false && !res?.reply,
                    });
                    if (petMessage) {
                        this._messages.push(petMessage);
                        replyText = petMessage.text;
                    }
                }
            } else {
                const petName = this._petDisplayName();
                replyText = this._L(
                    `${petName}收到你的消息啦：「${displayText}」✨`,
                    `${petName} heard you: "${displayText}" ✨`,
                );
                this._messages.push({
                    id: `pet-${Date.now()}-${seq}`,
                    role: 'assistant',
                    text: replyText,
                    timestamp: Date.now(),
                    source: 'local-persona',
                    model: '',
                    isError: false,
                });
            }
        } catch (err) {
            if (this._destroyed || seq !== this._requestSeq || requestPetId !== this._petId)
                return;
            const errMsg = this._L(
                `连接聊天引擎失败：${err?.message || String(err)}`,
                `Chat engine error: ${err?.message || String(err)}`,
            );
            this._messages.push({
                id: `err-${Date.now()}-${seq}`,
                role: 'assistant',
                text: errMsg,
                timestamp: Date.now(),
                source: this._config.mode,
                model: '',
                isError: true,
            });
        } finally {
            if (!this._destroyed && seq === this._requestSeq) {
                this._sending = false;
                this._renderHeader();
                this._renderMessages();
                this._renderChips();
                this._renderInputBar();
                if (replyText) {
                    try {
                        this._onPetReply(requestPetId, replyText);
                    } catch (cbErr) {
                        console.error('[chatDrawer] onPetReply callback error:', cbErr);
                    }
                }
            }
        }
    }

    setPet(petId) {
        const nextId = normalizePetId(petId);
        if (nextId === this._petId)
            return;
        this._petId = nextId;
        this._requestSeq += 1;
        this._sending = false;
        this._messages = [];
        this._syncTheme();
        this._renderAll();
        void this.refresh();
    }

    setLocale(locale) {
        const nextLocale = resolveLocale(locale ?? 'auto');
        if (nextLocale === this._locale)
            return;
        this._locale = nextLocale;
        this._renderAll();
    }

    async refresh() {
        if (this._destroyed || typeof this._api?.getChatState !== 'function')
            return;
        const targetPet = this._petId;
        try {
            const res = await this._api.getChatState(targetPet);
            if (this._destroyed || targetPet !== this._petId)
                return;
            const { config, messages } = extractChatState(res, targetPet);
            if (config) {
                this._config = config;
                this._apiKeyTouched = false;
            }
            if (messages) {
                this._messages = messages;
            }
            this._renderHeader();
            this._renderConfigControls();
            this._renderMessages();
        } catch (err) {
            console.error('[chatDrawer] getChatState failed:', err);
        }
    }

    destroy() {
        this._destroyed = true;
        this._requestSeq += 1;
        for (const id of this._timers)
            clearTimeout(id);
        this._timers.clear();
        this.element.replaceChildren();
    }
}
