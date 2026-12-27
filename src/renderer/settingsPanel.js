import {
    ALL_PROVIDER_IDS,
    DEFAULT_HOOK_PORT,
    DEFAULT_LOW_QUOTA_THRESHOLD,
    DEFAULT_PET_SIZE,
    DEFAULT_POLL_INTERVAL_MS,
    PET_SIZE_MAX,
    PET_SIZE_MIN,
    PET_SIZE_STEP,
    PROVIDER_META,
} from '../shared/constants.js';
import { getActiveProviderIds } from '../shared/flavors.js';
import { resolveLocale, t } from '../shared/i18n.js';
import { BUILTIN_SKINS, DEFAULT_SKIN_ID, getDefaultSkinIdForPet } from '../shared/skinCatalog.js';

const TIMEZONE_OPTIONS = Object.freeze([
    { value: 'auto', zh: '跟随系统时区', en: 'System Local Time Zone' },
    { value: 'Asia/Shanghai', zh: '中国标准时间 (Asia/Shanghai)', en: 'China Standard (Asia/Shanghai)' },
    { value: 'UTC', zh: '协调世界时 (UTC)', en: 'UTC' },
    { value: 'America/New_York', zh: '美国东部 (America/New_York)', en: 'US Eastern (America/New_York)' },
    { value: 'Europe/London', zh: '英国伦敦 (Europe/London)', en: 'UK London (Europe/London)' },
    { value: 'Asia/Tokyo', zh: '日本东京 (Asia/Tokyo)', en: 'Japan Tokyo (Asia/Tokyo)' },
]);

const SIMULATE_STATES = Object.freeze([
    { state: 'thinking', zh: '思考中', en: 'Thinking' },
    { state: 'coding', zh: '写代码', en: 'Coding' },
    { state: 'testing', zh: '跑测试', en: 'Testing' },
    { state: 'waiting_approval', zh: '等审批!', en: 'Approval!' },
    { state: 'completed', zh: '已完成', en: 'Completed' },
    { state: 'idle', zh: '待命', en: 'Idle' },
]);

const SNIPPET_TABS = Object.freeze([
    { id: 'codex', label: 'Codex' },
    { id: 'antigravity', label: 'Antigravity' },
    { id: 'claude', label: 'Claude Code' },
    { id: 'powershell', label: 'PowerShell' },
]);

const ALLOWED_EXTERNAL_RE = /^https:\/\//i;

function buildFallbackSnippets(port) {
    const p = Number.isSafeInteger(port) && port > 0 ? port : DEFAULT_HOOK_PORT;
    const endpoint = `http://127.0.0.1:${p}/event`;
    const powershell = `Invoke-RestMethod -Uri '${endpoint}' -Method Post -ContentType 'application/json' -Body '{"agent":"codex","state":"coding","task":"refactor","detail":"Editing files"}'`;
    const codex = `# Add to Codex notify hook or wrapper script:\n${powershell}`;
    const antigravity = `# Notify AI Pet when Antigravity agent runs:\ncurl -sS -X POST '${endpoint}' -H 'Content-Type: application/json' -d '{"agent":"antigravity","state":"thinking","task":"agent-turn","detail":"Planning edits"}'`;
    const claude = JSON.stringify({
        hooks: {
            PreToolUse: [
                {
                    hooks: [
                        {
                            type: 'command',
                            command: `curl -sS -X POST ${endpoint} -H "Content-Type: application/json" -d '{"agent":"claude","state":"coding","task":"tool","detail":"Running tool"}' || true`,
                        },
                    ],
                },
            ],
            Stop: [
                {
                    hooks: [
                        {
                            type: 'command',
                            command: `curl -sS -X POST ${endpoint} -H "Content-Type: application/json" -d '{"agent":"claude","state":"completed","task":"turn","detail":"Turn completed"}' || true`,
                        },
                    ],
                },
            ],
        },
    }, null, 2);
    return { port: p, endpoint, codex, antigravity, claude, powershell };
}

async function copyTextToClipboard(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to execCommand fallback
        }
    }
    if (typeof document !== 'undefined') {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        area.style.pointerEvents = 'none';
        document.body.appendChild(area);
        area.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } catch {
            ok = false;
        }
        area.remove();
        return ok;
    }
    return false;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined && text !== null)
        node.textContent = text;
    return node;
}

export class SettingsPanel {
    constructor({
        api,
        locale = 'auto',
        uiState = {},
        flavor = null,
        displays = [],
        skins = BUILTIN_SKINS,
        cliDetection = [],
        hookPort = null,
        hookSnippets = null,
        appVersion = '1.0.0',
        onClose = () => {},
        onSavePatch = async () => {},
        onSelectSkin = () => {},
        onSkinsReloaded = () => {},
    } = {}) {
        this._api = api ?? {};
        this._locale = resolveLocale(locale);
        this._uiState = { ...uiState };
        this._flavor = flavor;
        this._displays = Array.isArray(displays) ? displays : [];
        this._skins = Array.isArray(skins) && skins.length ? skins : [...BUILTIN_SKINS];
        this._cliDetection = Array.isArray(cliDetection) ? cliDetection : [];
        this._hookPort = Number.isSafeInteger(hookPort) ? hookPort : null;
        this._hookSnippets = hookSnippets ?? null;
        this._appVersion = appVersion || '1.0.0';

        this._onClose = onClose;
        this._onSavePatch = onSavePatch;
        this._onSelectSkin = onSelectSkin;
        this._onSkinsReloaded = onSkinsReloaded;

        this._open = false;
        this._activeTab = 'general';
        this._selectedSkinTarget = null;
        this._activeSnippetTab = 'codex';
        this._snippetsExpanded = true;
        this._simAgent = 'codex';
        this._updateStatus = null;
        this._checkingUpdate = false;
        this._detectingClis = false;
        this._reloadingSkins = false;
        this._testResults = new Map();
        this._testingProviders = new Set();
        this._diagnostics = null;
        this._loadingDiagnostics = false;
        this._copyTimers = new Set();

        this.element = document.createElement('div');
        this.element.className = 'ai-pet-settings-panel is-hidden';
        this.element.setAttribute('role', 'dialog');
        this.element.setAttribute('aria-modal', 'true');
        this.element.setAttribute('aria-label', t('settings.title', {}, this._locale));

        this._headerTitleEl = null;
        this._closeBtnEl = null;
        this._tabsEl = null;
        this._bodyEl = null;

        this._buildShell();
        this._renderBody();
    }

    get isOpen() {
        return this._open;
    }

    _isEn() {
        return this._locale === 'en-US';
    }

    _L(zh, en) {
        return this._isEn() ? en : zh;
    }

    _activeProviderIds() {
        return getActiveProviderIds(this._flavor, this._uiState.enabledProviders);
    }

    _buildShell() {
        this.element.replaceChildren();

        const header = el('div', 'ai-pet-settings-header');
        this._headerTitleEl = el('div', 'ai-pet-settings-title', t('settings.title', {}, this._locale));

        this._closeBtnEl = el('button', 'ai-pet-panel-btn ai-pet-panel-close', '×');
        this._closeBtnEl.type = 'button';
        this._closeBtnEl.title = t('settings.close', {}, this._locale);
        this._closeBtnEl.setAttribute('aria-label', t('settings.close', {}, this._locale));
        this._closeBtnEl.addEventListener('click', () => this.close());

        header.appendChild(this._headerTitleEl);
        header.appendChild(this._closeBtnEl);

        this._tabsEl = el('div', 'ai-pet-settings-tabs');
        this._tabsEl.setAttribute('role', 'tablist');

        this._bodyEl = el('div', 'ai-pet-settings-body');

        this.element.appendChild(header);
        this.element.appendChild(this._tabsEl);
        this.element.appendChild(this._bodyEl);

        this._renderTabs();
    }

    _renderTabs() {
        this._tabsEl.replaceChildren();
        const tabs = [
            { id: 'general', label: this._L('常规', 'General') },
            { id: 'providers', label: this._L('引擎与 CLI', 'Providers') },
            { id: 'skins', label: t('skin.title', {}, this._locale) },
            { id: 'hooks', label: this._L('联动与诊断', 'Hooks & Diag') },
        ];

        for (const tab of tabs) {
            const btn = el('button', `ai-pet-settings-tab${this._activeTab === tab.id ? ' is-active' : ''}`, tab.label);
            btn.type = 'button';
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', String(this._activeTab === tab.id));
            btn.addEventListener('click', () => {
                if (this._activeTab === tab.id)
                    return;
                this._activeTab = tab.id;
                this._renderTabs();
                this._renderBody();
                if (tab.id === 'hooks')
                    void this._refreshDiagnostics();
                else if (tab.id === 'providers' && !this._cliDetection.length)
                    void this._runDetectClis();
            });
            this._tabsEl.appendChild(btn);
        }
    }

    open(initialTab = null) {
        if (initialTab && ['general', 'providers', 'skins', 'hooks'].includes(initialTab))
            this._activeTab = initialTab;
        this._open = true;
        this.element.classList.remove('is-hidden');
        this._renderTabs();
        this._renderBody();
        if (this._activeTab === 'hooks')
            void this._refreshDiagnostics();
        else if (this._activeTab === 'providers' && !this._cliDetection.length)
            void this._runDetectClis();
    }

    close() {
        if (!this._open)
            return;
        this._open = false;
        this.element.classList.add('is-hidden');
        this._onClose();
    }

    toggle(initialTab = null) {
        if (this._open && (!initialTab || initialTab === this._activeTab))
            this.close();
        else
            this.open(initialTab);
    }

    setLocale(locale) {
        const resolved = resolveLocale(locale ?? 'auto');
        if (resolved === this._locale)
            return;
        this._locale = resolved;
        this.element.setAttribute('aria-label', t('settings.title', {}, this._locale));
        if (this._headerTitleEl)
            this._headerTitleEl.textContent = t('settings.title', {}, this._locale);
        if (this._closeBtnEl) {
            this._closeBtnEl.title = t('settings.close', {}, this._locale);
            this._closeBtnEl.setAttribute('aria-label', t('settings.close', {}, this._locale));
        }
        this._renderTabs();
        this._renderBody();
    }

    updateState({
        uiState,
        displays,
        skins,
        cliDetection,
        hookPort,
        hookSnippets,
        appVersion,
    } = {}) {
        let shouldRender = false;
        if (uiState && typeof uiState === 'object') {
            this._uiState = { ...this._uiState, ...uiState };
            shouldRender = true;
        }
        if (Array.isArray(displays)) {
            this._displays = displays;
            shouldRender = true;
        }
        if (Array.isArray(skins) && skins.length) {
            this._skins = skins;
            shouldRender = true;
        }
        if (Array.isArray(cliDetection)) {
            this._cliDetection = cliDetection;
            shouldRender = true;
        }
        if (hookPort !== undefined) {
            this._hookPort = Number.isSafeInteger(hookPort) ? hookPort : null;
            shouldRender = true;
        }
        if (hookSnippets && typeof hookSnippets === 'object') {
            this._hookSnippets = hookSnippets;
            shouldRender = true;
        }
        if (typeof appVersion === 'string' && appVersion.trim()) {
            this._appVersion = appVersion.trim();
            shouldRender = true;
        }
        if (shouldRender && this._open)
            this._renderBody();
    }

    async _commitPatch(patch) {
        this._uiState = { ...this._uiState, ...patch };
        try {
            const saved = await this._onSavePatch(patch);
            if (saved && typeof saved === 'object')
                this._uiState = { ...this._uiState, ...saved };
        } catch (error) {
            console.error('[settingsPanel] Failed to save patch:', error);
        }
    }

    _flashButtonText(button, tempText, durationMs = 1500) {
        const prev = button.dataset.origText ?? button.textContent;
        button.dataset.origText = prev;
        button.textContent = tempText;
        const timer = setTimeout(() => {
            this._copyTimers.delete(timer);
            button.textContent = prev;
        }, durationMs);
        this._copyTimers.add(timer);
    }

    _renderBody() {
        if (!this._bodyEl)
            return;
        const scrollTop = this._bodyEl.scrollTop;
        this._bodyEl.replaceChildren();

        if (this._activeTab === 'general')
            this._renderGeneralTab(this._bodyEl);
        else if (this._activeTab === 'providers')
            this._renderProvidersTab(this._bodyEl);
        else if (this._activeTab === 'skins')
            this._renderSkinsTab(this._bodyEl);
        else if (this._activeTab === 'hooks')
            this._renderHooksTab(this._bodyEl);

        this._bodyEl.scrollTop = scrollTop;
    }

    _renderGeneralTab(container) {
        const sectionMain = el('div', 'ai-pet-settings-section');

        // 1. Language selector
        sectionMain.appendChild(this._createSelectRow({
            label: t('settings.language', {}, this._locale),
            value: this._uiState.locale ?? 'auto',
            options: [
                { value: 'auto', label: t('settings.languageAuto', {}, this._locale) },
                { value: 'zh-CN', label: t('settings.languageZh', {}, this._locale) },
                { value: 'en-US', label: t('settings.languageEn', {}, this._locale) },
            ],
            onChange: value => void this._commitPatch({ locale: value }),
        }));

        // 2. Timezone selector
        const currentTz = this._uiState.timeZone ?? 'auto';
        const tzOptions = TIMEZONE_OPTIONS.map(opt => ({
            value: opt.value,
            label: this._L(opt.zh, opt.en),
        }));
        if (!tzOptions.some(o => o.value === currentTz)) {
            tzOptions.push({ value: currentTz, label: currentTz });
        }
        sectionMain.appendChild(this._createSelectRow({
            label: t('settings.timeZone', {}, this._locale),
            value: currentTz,
            options: tzOptions,
            onChange: value => void this._commitPatch({ timeZone: value }),
        }));

        // 3. Poll Interval slider (15s - 300s, step 5s)
        const pollSec = Math.round((this._uiState.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS) / 1000);
        sectionMain.appendChild(this._createSliderRow({
            label: t('settings.pollInterval', {}, this._locale),
            min: 15,
            max: 300,
            step: 5,
            value: Math.min(300, Math.max(15, pollSec)),
            formatValue: v => `${v}s`,
            onCommit: v => void this._commitPatch({ pollIntervalMs: v * 1000 }),
        }));

        // 4. Low Quota Threshold slider (5% - 50%, step 5%)
        const lowThreshold = this._uiState.lowQuotaThreshold ?? DEFAULT_LOW_QUOTA_THRESHOLD;
        sectionMain.appendChild(this._createSliderRow({
            label: t('settings.lowThreshold', {}, this._locale),
            min: 5,
            max: 50,
            step: 5,
            value: Math.min(50, Math.max(5, Math.round(lowThreshold))),
            formatValue: v => `${v}%`,
            onCommit: v => void this._commitPatch({ lowQuotaThreshold: v }),
        }));

        // 5. Pet Size slider (64px - 192px, step 8px)
        const sizeVal = this._uiState.size ?? DEFAULT_PET_SIZE;
        sectionMain.appendChild(this._createSliderRow({
            label: t('settings.petSize', {}, this._locale),
            min: PET_SIZE_MIN,
            max: PET_SIZE_MAX,
            step: PET_SIZE_STEP,
            value: Math.min(PET_SIZE_MAX, Math.max(PET_SIZE_MIN, Math.round(sizeVal))),
            formatValue: v => `${v}px`,
            onInput: v => void this._commitPatch({ size: v }),
            onCommit: v => void this._commitPatch({ size: v }),
        }));

        // 6. Display / Multi-Monitor selector
        const displayOptions = [
            { value: 'primary', label: this._L('主显示器', 'Primary Display') },
            { value: 'all', label: this._L('跨越全部显示器', 'Span All Monitors') },
        ];
        this._displays.forEach((disp, index) => {
            if (!disp || disp.id === undefined || disp.id === null)
                return;
            const value = typeof disp.value === 'string' && disp.value
                ? disp.value
                : `display:${disp.id}`;
            const w = disp.workArea?.width ?? disp.bounds?.width;
            const h = disp.workArea?.height ?? disp.bounds?.height;
            const res = w && h ? ` (${w}×${h})` : '';
            const primaryTag = (disp.primary || disp.isPrimary)
                ? this._L(' · 主屏', ' · Primary')
                : '';
            const name = disp.label || `${this._L('显示器', 'Display')} ${index + 1}`;
            displayOptions.push({ value, label: `${name}${res}${primaryTag}` });
        });
        let currentDisplayMode = this._uiState.displayMode ?? 'primary';
        if (!displayOptions.some(o => o.value === currentDisplayMode)) {
            const matchById = displayOptions.find(o => o.value === `display:${currentDisplayMode}`);
            if (matchById)
                currentDisplayMode = matchById.value;
            else
                displayOptions.push({ value: currentDisplayMode, label: currentDisplayMode });
        }
        sectionMain.appendChild(this._createSelectRow({
            label: this._L('显示屏幕 / 多屏模式', 'Display / Multi-Monitor'),
            value: currentDisplayMode,
            options: displayOptions,
            onChange: value => void this._commitPatch({ displayMode: value }),
        }));

        // 7. Pet Activity Range / Roaming Zone selector
        sectionMain.appendChild(this._createSelectRow({
            label: this._L('桌宠活动范围', 'Pet Activity Range'),
            value: this._uiState.activityZone ?? 'bottom-bar',
            options: [
                { value: 'bottom-bar', label: this._L('底部任务栏附近（默认）', 'Bottom Taskbar Strip (Default)') },
                { value: 'bottom-right', label: this._L('右下角托盘附近', 'Bottom-Right Tray Corner') },
                { value: 'bottom-left', label: this._L('左下角开始菜单附近', 'Bottom-Left Corner') },
                { value: 'bottom-half', label: this._L('屏幕下半区', 'Lower Half of Screen') },
                { value: 'full', label: this._L('全屏自由活动', 'Full Screen Roaming') },
            ],
            onChange: value => void this._commitPatch({ activityZone: value }),
        }));

        container.appendChild(sectionMain);

        // Checkboxes section
        const sectionToggles = el('div', 'ai-pet-settings-section');
        sectionToggles.appendChild(el('div', 'ai-pet-settings-section-title', this._L('行为与交互', 'Behavior & Overlay')));

        const checkboxes = [
            {
                label: this._L('全屏应用时自动隐藏', 'Auto-Hide in Fullscreen Apps'),
                checked: Boolean(this._uiState.autoHideFullscreen),
                onChange: checked => void this._commitPatch({ autoHideFullscreen: checked }),
            },
            {
                label: this._L('点击桌宠不抢占当前窗口焦点', 'Non-Focus-Stealing Clicks'),
                checked: !this._uiState.stealFocus,
                onChange: checked => void this._commitPatch({ stealFocus: !checked }),
            },
            {
                label: this._L('原生桌面通知提醒', 'Native Desktop Notifications'),
                checked: this._uiState.notificationsEnabled !== false,
                onChange: checked => void this._commitPatch({ notificationsEnabled: checked }),
            },
            {
                label: this._L('桌面漫步模式', 'Wander Mode'),
                checked: this._uiState.wanderMode !== false,
                onChange: checked => void this._commitPatch({ wanderMode: checked }),
            },
            {
                label: this._L('自动互动小剧场', 'Auto Skit'),
                checked: this._uiState.autoSkit !== false,
                onChange: checked => void this._commitPatch({ autoSkit: checked }),
            },
            {
                label: this._L('静音小剧场（免打扰）', 'Quiet Skit (Do Not Disturb)'),
                checked: Boolean(this._uiState.quietSkit),
                onChange: checked => void this._commitPatch({ quietSkit: checked }),
            },
        ];

        for (const item of checkboxes) {
            sectionToggles.appendChild(this._createToggleRow(item));
        }
        container.appendChild(sectionToggles);

        // Version & Updates section
        const sectionUpdate = el('div', 'ai-pet-settings-section');
        const updateRow = el('div', 'ai-pet-settings-update-row');

        const versionText = el('div', 'ai-pet-settings-version', `${t('app.name', {}, this._locale)} v${this._appVersion}`);
        const checkBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary',
            this._checkingUpdate ? this._L('检查中…', 'Checking…') : this._L('检查更新', 'Check for Updates'));
        checkBtn.type = 'button';
        checkBtn.disabled = this._checkingUpdate || typeof this._api.checkForUpdates !== 'function';
        checkBtn.addEventListener('click', () => void this._runCheckForUpdates());

        updateRow.appendChild(versionText);
        updateRow.appendChild(checkBtn);
        sectionUpdate.appendChild(updateRow);

        if (this._updateStatus) {
            const box = el('div', `ai-pet-update-status${this._updateStatus.updateAvailable ? ' is-available' : ''}${this._updateStatus.error ? ' is-error' : ''}`);
            if (this._updateStatus.error) {
                box.textContent = `${this._L('检查更新失败：', 'Update check failed: ')}${this._updateStatus.error}`;
            } else if (this._updateStatus.updateAvailable) {
                const msg = el('div', 'ai-pet-update-msg',
                    this._L(
                        `发现新版本 v${this._updateStatus.latestVersion}（当前 v${this._updateStatus.currentVersion || this._appVersion}）`,
                        `New version v${this._updateStatus.latestVersion} available (current v${this._updateStatus.currentVersion || this._appVersion})`,
                    ));
                box.appendChild(msg);
                if (this._updateStatus.notes) {
                    const notes = el('div', 'ai-pet-update-notes', String(this._updateStatus.notes).slice(0, 220));
                    box.appendChild(notes);
                }
                if (this._updateStatus.releaseUrl && ALLOWED_EXTERNAL_RE.test(this._updateStatus.releaseUrl)) {
                    const linkBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-accent', this._L('前往下载 Release ↗', 'Open Release Page ↗'));
                    linkBtn.type = 'button';
                    linkBtn.addEventListener('click', () => {
                        this._api.openExternal?.(this._updateStatus.releaseUrl)?.catch?.(() => {});
                    });
                    box.appendChild(linkBtn);
                }
            } else {
                box.textContent = this._L(
                    `已是最新版本 (v${this._updateStatus.currentVersion || this._appVersion})`,
                    `You are up to date (v${this._updateStatus.currentVersion || this._appVersion})`,
                );
            }
            sectionUpdate.appendChild(box);
        }

        container.appendChild(sectionUpdate);
    }

    async _runCheckForUpdates() {
        if (this._checkingUpdate || typeof this._api.checkForUpdates !== 'function')
            return;
        this._checkingUpdate = true;
        this._renderBody();
        try {
            const res = await this._api.checkForUpdates();
            this._updateStatus = res ?? { ok: false, error: this._L('无返回结果', 'No response') };
        } catch (error) {
            this._updateStatus = { ok: false, error: error?.message || String(error) };
        } finally {
            this._checkingUpdate = false;
            if (this._open && this._activeTab === 'general')
                this._renderBody();
        }
    }

    _renderProvidersTab(container) {
        const topBar = el('div', 'ai-pet-settings-toolbar');
        const subtitle = el('div', 'ai-pet-settings-hint',
            this._L('启用想要在桌面展示的 AI 助手，可自定义 CLI 路径或一键检测。',
                'Toggle AI companions to show on desktop and configure or test CLI paths.'));
        const detectBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary',
            this._detectingClis ? this._L('探测中…', 'Detecting…') : this._L('自动探测全部 CLI', 'Auto-Detect CLIs'));
        detectBtn.type = 'button';
        detectBtn.disabled = this._detectingClis || typeof this._api.detectClis !== 'function';
        detectBtn.addEventListener('click', () => void this._runDetectClis());

        topBar.appendChild(subtitle);
        topBar.appendChild(detectBtn);
        container.appendChild(topBar);

        const activeIds = new Set(this._activeProviderIds());
        const cliById = new Map(this._cliDetection.map(item => [item.id, item]));
        const cliPaths = this._uiState.cliPaths && typeof this._uiState.cliPaths === 'object'
            ? this._uiState.cliPaths
            : {};

        for (const id of ALL_PROVIDER_IDS) {
            const meta = PROVIDER_META[id];
            const enabled = activeIds.has(id);
            const detection = cliById.get(id);
            const source = detection?.source ?? 'missing';
            const testing = this._testingProviders.has(id);
            const testResult = this._testResults.get(id);

            const card = el('div', `ai-pet-provider-card${enabled ? ' is-enabled' : ''}`);
            card.style.setProperty('--provider-accent', meta.accent);

            // Row 1: checkbox + name + pet role + detection badge + Test button
            const headerRow = el('div', 'ai-pet-provider-header');

            const toggleLabel = el('label', 'ai-pet-provider-toggle');
            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = enabled;
            checkbox.disabled = enabled && activeIds.size <= 1;
            checkbox.addEventListener('change', () => {
                const next = new Set(activeIds);
                if (checkbox.checked) {
                    next.add(id);
                } else {
                    if (next.size <= 1) {
                        checkbox.checked = true;
                        return;
                    }
                    next.delete(id);
                }
                const ordered = ALL_PROVIDER_IDS.filter(pid => next.has(pid));
                void this._commitPatch({ enabledProviders: ordered }).then(() => {
                    if (this._open && this._activeTab === 'providers')
                        this._renderBody();
                });
            });

            const dot = el('span', 'ai-pet-provider-dot');
            dot.style.backgroundColor = meta.accent;

            const nameSpan = el('span', 'ai-pet-provider-name', meta.label);
            const petTag = el('span', 'ai-pet-provider-pet', this._isEn() ? meta.petNameEn : meta.petName);

            toggleLabel.appendChild(checkbox);
            toggleLabel.appendChild(dot);
            toggleLabel.appendChild(nameSpan);
            toggleLabel.appendChild(petTag);

            const rightControls = el('div', 'ai-pet-provider-actions');
            const badge = el('span', `ai-pet-cli-badge is-${source}`, this._cliSourceLabel(source));
            if (detection?.resolvedPath)
                badge.title = detection.resolvedPath;

            const testBtn = el('button', 'ai-pet-panel-btn',
                testing ? this._L('测试中…', 'Testing…') : this._L('测试', 'Test'));
            testBtn.type = 'button';
            testBtn.disabled = testing || typeof this._api.testProvider !== 'function';
            testBtn.addEventListener('click', () => void this._runTestProvider(id));

            rightControls.appendChild(badge);
            rightControls.appendChild(testBtn);

            headerRow.appendChild(toggleLabel);
            headerRow.appendChild(rightControls);
            card.appendChild(headerRow);

            // Row 2: Custom CLI path input
            const pathRow = el('div', 'ai-pet-provider-path-row');
            const pathInput = document.createElement('input');
            pathInput.type = 'text';
            pathInput.className = 'ai-pet-text-input';
            pathInput.value = cliPaths[id] ?? '';
            pathInput.placeholder = detection?.resolvedPath
                ? `${this._L('已自动探测：', 'Auto-detected: ')}${detection.resolvedPath}`
                : `${this._L('自定义路径，例如 ', 'Custom CLI path, e.g. ')}${meta.cliName} (${meta.envVar})`;
            pathInput.setAttribute('aria-label', `${meta.label} CLI Path`);

            const commitPath = () => {
                const trimmed = pathInput.value.trim();
                const current = cliPaths[id] ?? '';
                if (trimmed === current)
                    return;
                void this._commitPatch({ cliPaths: { [id]: trimmed } }).then(() => {
                    if (typeof this._api.detectClis === 'function')
                        return this._runDetectClis();
                });
            };
            pathInput.addEventListener('change', commitPath);
            pathInput.addEventListener('keydown', e => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    commitPath();
                }
            });

            pathRow.appendChild(pathInput);
            card.appendChild(pathRow);

            // Row 3: Live test result if available
            if (testResult) {
                const resLine = el('div', `ai-pet-provider-test-result ${testResult.ok ? 'is-ok' : 'is-error'}`);
                const latencyStr = Number.isFinite(testResult.latencyMs) ? ` · ${testResult.latencyMs}ms` : '';
                if (testResult.ok) {
                    const winCount = Array.isArray(testResult.provider?.windows) ? testResult.provider.windows.length : 0;
                    resLine.textContent = this._L(
                        `✓ 连接正常（${winCount} 个额度窗口${latencyStr}）`,
                        `✓ Connected (${winCount} window(s)${latencyStr})`,
                    );
                } else {
                    const errText = testResult.provider?.error || testResult.error || this._L('暂不可用', 'Unavailable');
                    resLine.textContent = `✕ ${errText}${latencyStr}`;
                }
                card.appendChild(resLine);
            }

            container.appendChild(card);
        }
    }

    _cliSourceLabel(source) {
        const labels = {
            path: this._L('PATH', 'PATH'),
            fallback: this._L('自动兜底', 'Fallback'),
            env: this._L('环境变量', 'Env'),
            custom: this._L('自定义', 'Custom'),
            missing: this._L('未找到', 'Missing'),
        };
        return labels[source] ?? source;
    }

    async _runDetectClis() {
        if (this._detectingClis || typeof this._api.detectClis !== 'function')
            return;
        this._detectingClis = true;
        if (this._open && this._activeTab === 'providers')
            this._renderBody();
        try {
            const list = await this._api.detectClis();
            if (Array.isArray(list))
                this._cliDetection = list;
        } catch (error) {
            console.error('[settingsPanel] CLI detection failed:', error);
        } finally {
            this._detectingClis = false;
            if (this._open && this._activeTab === 'providers')
                this._renderBody();
        }
    }

    async _runTestProvider(providerId) {
        if (this._testingProviders.has(providerId) || typeof this._api.testProvider !== 'function')
            return;
        this._testingProviders.add(providerId);
        this._renderBody();
        try {
            const res = await this._api.testProvider(providerId);
            const provider = res?.provider ?? res?.entry ?? null;
            const ok = typeof res?.ok === 'boolean' ? res.ok : provider?.status === 'ok';
            const latencyMs = Number.isFinite(res?.latencyMs) ? Math.round(res.latencyMs) : null;
            this._testResults.set(providerId, { ok, provider, latencyMs, error: res?.error ?? null });
        } catch (error) {
            this._testResults.set(providerId, { ok: false, provider: null, latencyMs: null, error: error?.message || String(error) });
        } finally {
            this._testingProviders.delete(providerId);
            if (this._open && this._activeTab === 'providers')
                this._renderBody();
        }
    }

    _renderSkinsTab(container) {
        const toolbar = el('div', 'ai-pet-settings-toolbar');
        const actions = el('div', 'ai-pet-btn-group');

        const openFolderBtn = el('button', 'ai-pet-panel-btn', t('skin.openFolder', {}, this._locale));
        openFolderBtn.type = 'button';
        openFolderBtn.disabled = typeof this._api.openSkinsFolder !== 'function';
        openFolderBtn.addEventListener('click', () => {
            this._api.openSkinsFolder?.()?.catch?.(err => console.error('[settingsPanel] openSkinsFolder failed:', err));
        });

        const reloadBtn = el('button', 'ai-pet-panel-btn ai-pet-btn-primary',
            this._reloadingSkins ? this._L('重载中…', 'Reloading…') : t('skin.reload', {}, this._locale));
        reloadBtn.type = 'button';
        reloadBtn.disabled = this._reloadingSkins || typeof this._api.reloadSkins !== 'function';
        reloadBtn.addEventListener('click', () => void this._runReloadSkins());

        actions.appendChild(openFolderBtn);
        actions.appendChild(reloadBtn);
        toolbar.appendChild(actions);
        container.appendChild(toolbar);

        const activeIds = this._activeProviderIds();
        if (!this._selectedSkinTarget || (this._selectedSkinTarget !== 'all' && !activeIds.includes(this._selectedSkinTarget))) {
            this._selectedSkinTarget = activeIds[0] ?? 'all';
        }

        const skinByPet = this._uiState.skinByPet && typeof this._uiState.skinByPet === 'object'
            ? this._uiState.skinByPet
            : {};
        const globalSkinId = this._uiState.skinId ?? DEFAULT_SKIN_ID;
        const resolvePetSkinId = petId => skinByPet[petId] || getDefaultSkinIdForPet(petId, globalSkinId);
        const skinNameById = skinId => {
            const found = this._skins.find(s => s.id === skinId);
            if (!found)
                return skinId;
            return this._isEn() ? (found.nameEn || found.name) : found.name;
        };

        // Per-pet independent skin target switcher
        const targetBar = el('div', 'ai-pet-skin-targets');
        const PET_EMOJI = { codex: '🐉', antigravity: '🐱', claude: '🦊', cursor: '🦉', copilot: '🐕' };
        for (const pid of activeIds) {
            const meta = PROVIDER_META[pid] ?? { petName: pid, petNameEn: pid, accent: '#c3b9f5' };
            const currentPetSkinId = resolvePetSkinId(pid);
            const btn = el('button', `ai-pet-skin-target-btn${this._selectedSkinTarget === pid ? ' is-active' : ''}`);
            btn.type = 'button';
            btn.style.setProperty('--target-accent', meta.accent);
            btn.appendChild(el('span', 'ai-pet-skin-target-label', `${PET_EMOJI[pid] ?? '✨'} ${this._isEn() ? meta.petNameEn : meta.petName}`));
            btn.appendChild(el('span', 'ai-pet-skin-target-badge', skinNameById(currentPetSkinId)));
            btn.addEventListener('click', () => {
                this._selectedSkinTarget = pid;
                this._renderBody();
            });
            targetBar.appendChild(btn);
        }
        if (activeIds.length > 1) {
            const allBtn = el('button', `ai-pet-skin-target-btn${this._selectedSkinTarget === 'all' ? ' is-active' : ''}`);
            allBtn.type = 'button';
            allBtn.appendChild(el('span', 'ai-pet-skin-target-label', this._L('✨ 全部联动', '✨ Sync All')));
            allBtn.addEventListener('click', () => {
                this._selectedSkinTarget = 'all';
                this._renderBody();
            });
            targetBar.appendChild(allBtn);
        }
        container.appendChild(targetBar);

        const activeSkinId = this._selectedSkinTarget === 'all'
            ? globalSkinId
            : resolvePetSkinId(this._selectedSkinTarget);
        const grid = el('div', 'ai-pet-skin-grid');

        for (const skin of this._skins) {
            const isActive = skin.id === activeSkinId;
            const card = el('button', `ai-pet-skin-card${isActive ? ' is-active' : ''}`);
            card.type = 'button';
            card.addEventListener('click', () => {
                if (this._selectedSkinTarget === 'all') {
                    const nextMap = { ...skinByPet };
                    for (const pid of activeIds)
                        nextMap[pid] = skin.id;
                    this._uiState.skinId = skin.id;
                    this._uiState.skinByPet = nextMap;
                    this._onSelectSkin(skin.id, null);
                    void this._commitPatch({ skinId: skin.id, skinByPet: nextMap });
                } else {
                    const targetPet = this._selectedSkinTarget;
                    const nextMap = { ...skinByPet, [targetPet]: skin.id };
                    this._uiState.skinByPet = nextMap;
                    this._onSelectSkin(skin.id, targetPet);
                    void this._commitPatch({ skinByPet: nextMap });
                }
                this._renderBody();
            });

            // Preview swatch strip
            const swatches = el('div', 'ai-pet-skin-swatches');
            const theme = skin.theme ?? {};
            for (const color of [theme.cardBg, theme.cardBorder, theme.accentColor, theme.auraColor]) {
                if (!color)
                    continue;
                const sw = el('span', 'ai-pet-skin-swatch');
                sw.style.background = color;
                swatches.appendChild(sw);
            }
            if (isActive) {
                const check = el('span', 'ai-pet-skin-check', `✓ ${t('skin.active', {}, this._locale)}`);
                swatches.appendChild(check);
            }

            const title = el('div', 'ai-pet-skin-name', this._isEn() ? (skin.nameEn || skin.name) : skin.name);
            const desc = el('div', 'ai-pet-skin-desc', this._isEn() ? (skin.descriptionEn || skin.description || '') : (skin.description || ''));
            const meta = el('div', 'ai-pet-skin-meta',
                `${t('skin.author', { author: skin.author || 'Unknown' }, this._locale)} · ${skin.builtin ? t('skin.builtin', {}, this._locale) : t('skin.custom', {}, this._locale)}`);

            card.appendChild(swatches);
            card.appendChild(title);
            card.appendChild(desc);
            card.appendChild(meta);
            grid.appendChild(card);
        }

        container.appendChild(grid);

        const guide = el('div', 'ai-pet-skin-guide');
        guide.textContent = this._L(
            '自定义皮肤指南：点击上方「打开皮肤文件夹」，新建子目录并放入 manifest.json（含 id、name、theme 与 characters 配置）以及可选图片资源，然后点击「重新扫描」即可实时生效。',
            'Custom Skin Guide: Click "Open Skins Folder", create a subfolder with a manifest.json (id, name, theme, characters) and optional sprite assets, then click "Reload Skins" to apply live.',
        );
        container.appendChild(guide);
    }

    async _runReloadSkins() {
        if (this._reloadingSkins || typeof this._api.reloadSkins !== 'function')
            return;
        this._reloadingSkins = true;
        this._renderBody();
        try {
            const skins = await this._api.reloadSkins();
            if (Array.isArray(skins) && skins.length) {
                this._skins = skins;
                this._onSkinsReloaded(skins);
            }
        } catch (error) {
            console.error('[settingsPanel] Failed to reload skins:', error);
        } finally {
            this._reloadingSkins = false;
            if (this._open && this._activeTab === 'skins')
                this._renderBody();
        }
    }

    _renderHooksTab(container) {
        // 1. Activity Watcher toggle & Hook Port
        const watcherSection = el('div', 'ai-pet-settings-section');
        watcherSection.appendChild(el('div', 'ai-pet-settings-section-title', t('settings.hookServer', {}, this._locale)));

        watcherSection.appendChild(this._createToggleRow({
            label: t('settings.hookEnabled', {}, this._locale),
            checked: this._uiState.activityWatcherEnabled !== false,
            onChange: checked => {
                void this._commitPatch({ activityWatcherEnabled: checked }).then(() => this._refreshDiagnostics());
            },
        }));

        const portRow = el('div', 'ai-pet-settings-row');
        const portLabel = el('label', 'ai-pet-settings-label', t('settings.hookPort', {}, this._locale));
        const portInput = document.createElement('input');
        portInput.type = 'number';
        portInput.className = 'ai-pet-text-input ai-pet-port-input';
        portInput.min = '1024';
        portInput.max = '65535';
        portInput.value = String(this._uiState.hookPort ?? DEFAULT_HOOK_PORT);
        portInput.addEventListener('change', () => {
            const parsed = Number.parseInt(portInput.value, 10);
            if (!Number.isSafeInteger(parsed) || parsed < 1024 || parsed > 65535) {
                portInput.value = String(this._uiState.hookPort ?? DEFAULT_HOOK_PORT);
                return;
            }
            void this._commitPatch({ hookPort: parsed }).then(() => this._refreshDiagnostics());
        });
        portRow.appendChild(portLabel);
        portRow.appendChild(portInput);
        watcherSection.appendChild(portRow);

        const activePort = this._diagnostics?.hookPort ?? this._hookPort;
        const portIndicator = el('div', `ai-pet-hook-status${activePort ? ' is-live' : ''}`);
        portIndicator.textContent = activePort
            ? `● http://127.0.0.1:${activePort}/event`
            : `○ ${t('diag.hookStopped', {}, this._locale)}`;
        watcherSection.appendChild(portIndicator);

        container.appendChild(watcherSection);

        // 2. Quick Simulate Activity bar
        const simSection = el('div', 'ai-pet-settings-section');
        simSection.appendChild(el('div', 'ai-pet-settings-section-title', this._L('模拟 Agent 活动（实时预览桌宠反应）', 'Simulate Agent Activity')));

        const simControls = el('div', 'ai-pet-sim-controls');
        const agentSelect = document.createElement('select');
        agentSelect.className = 'ai-pet-select ai-pet-sim-select';
        const availableAgents = this._activeProviderIds();
        if (!availableAgents.includes(this._simAgent))
            this._simAgent = availableAgents[0] ?? 'codex';
        for (const id of ALL_PROVIDER_IDS) {
            const meta = PROVIDER_META[id];
            const opt = document.createElement('option');
            opt.value = id;
            opt.textContent = `${meta.label}${availableAgents.includes(id) ? '' : this._L(' (未启用)', ' (off)')}`;
            if (id === this._simAgent)
                opt.selected = true;
            agentSelect.appendChild(opt);
        }
        agentSelect.addEventListener('change', () => {
            this._simAgent = agentSelect.value;
        });
        simControls.appendChild(agentSelect);

        const simBtns = el('div', 'ai-pet-sim-buttons');
        for (const item of SIMULATE_STATES) {
            const btn = el('button', `ai-pet-panel-btn ai-pet-sim-btn is-${item.state}`, this._L(item.zh, item.en));
            btn.type = 'button';
            btn.disabled = typeof this._api.simulateActivity !== 'function';
            btn.addEventListener('click', () => {
                const detail = this._L(`手动模拟：${item.zh}`, `Simulated: ${item.en}`);
                this._api.simulateActivity?.(this._simAgent, item.state, detail)?.catch?.(() => {});
            });
            simBtns.appendChild(btn);
        }
        simControls.appendChild(simBtns);
        simSection.appendChild(simControls);
        container.appendChild(simSection);

        // 3. Hook Snippets (collapsible & tabbed)
        const snippetSection = el('div', 'ai-pet-settings-section');
        const snippetHeader = el('div', 'ai-pet-settings-collapsible-header');
        const toggleBtn = el('button', 'ai-pet-collapsible-toggle',
            `${this._snippetsExpanded ? '▾' : '▸'} ${this._L('Hook 配置代码', 'Hook Configuration Snippets')}`);
        toggleBtn.type = 'button';
        toggleBtn.addEventListener('click', () => {
            this._snippetsExpanded = !this._snippetsExpanded;
            this._renderBody();
        });
        snippetHeader.appendChild(toggleBtn);
        snippetSection.appendChild(snippetHeader);

        if (this._snippetsExpanded) {
            const effectivePort = activePort ?? this._uiState.hookPort ?? DEFAULT_HOOK_PORT;
            const snippets = (this._hookSnippets && this._hookSnippets.port === effectivePort)
                ? this._hookSnippets
                : buildFallbackSnippets(effectivePort);

            const subTabs = el('div', 'ai-pet-subtabs');
            for (const tab of SNIPPET_TABS) {
                const btn = el('button', `ai-pet-subtab${this._activeSnippetTab === tab.id ? ' is-active' : ''}`, tab.label);
                btn.type = 'button';
                btn.addEventListener('click', () => {
                    this._activeSnippetTab = tab.id;
                    this._renderBody();
                });
                subTabs.appendChild(btn);
            }

            const copySnippetBtn = el('button', 'ai-pet-panel-btn ai-pet-copy-btn', this._L('复制代码', 'Copy'));
            copySnippetBtn.type = 'button';
            const snippetCode = snippets[this._activeSnippetTab] ?? '';
            copySnippetBtn.addEventListener('click', async () => {
                const ok = await copyTextToClipboard(snippetCode);
                if (ok)
                    this._flashButtonText(copySnippetBtn, t('diag.copied', {}, this._locale));
            });
            subTabs.appendChild(copySnippetBtn);

            snippetSection.appendChild(subTabs);

            const codeBox = el('pre', 'ai-pet-code-box');
            const codeEl = document.createElement('code');
            codeEl.textContent = snippetCode;
            codeBox.appendChild(codeEl);
            snippetSection.appendChild(codeBox);
        }
        container.appendChild(snippetSection);

        // 4. Diagnostic Logs viewer
        const diagSection = el('div', 'ai-pet-settings-section');
        const diagHeader = el('div', 'ai-pet-settings-toolbar');
        diagHeader.appendChild(el('div', 'ai-pet-settings-section-title', this._L('实时诊断日志', 'Diagnostic Logs')));

        const diagActions = el('div', 'ai-pet-btn-group');
        const refreshLogBtn = el('button', 'ai-pet-panel-btn',
            this._loadingDiagnostics ? t('quota.refreshing', {}, this._locale) : t('quota.refreshNow', {}, this._locale));
        refreshLogBtn.type = 'button';
        refreshLogBtn.disabled = this._loadingDiagnostics || typeof this._api.getDiagnostics !== 'function';
        refreshLogBtn.addEventListener('click', () => void this._refreshDiagnostics());

        const copyAllBtn = el('button', 'ai-pet-panel-btn', this._L('复制全部', 'Copy All'));
        copyAllBtn.type = 'button';
        copyAllBtn.addEventListener('click', async () => {
            const report = this._formatDiagnosticReport();
            const ok = await copyTextToClipboard(report);
            if (ok)
                this._flashButtonText(copyAllBtn, t('diag.copied', {}, this._locale));
        });

        const clearBtn = el('button', 'ai-pet-panel-btn', this._L('清空', 'Clear'));
        clearBtn.type = 'button';
        clearBtn.disabled = typeof this._api.clearDiagnostics !== 'function';
        clearBtn.addEventListener('click', async () => {
            try {
                await this._api.clearDiagnostics?.();
                await this._refreshDiagnostics();
            } catch (error) {
                console.error('[settingsPanel] Failed to clear diagnostics:', error);
            }
        });

        diagActions.appendChild(refreshLogBtn);
        diagActions.appendChild(copyAllBtn);
        diagActions.appendChild(clearBtn);
        diagHeader.appendChild(diagActions);
        diagSection.appendChild(diagHeader);

        if (this._diagnostics?.dataDir) {
            diagSection.appendChild(el('div', 'ai-pet-settings-hint',
                `${t('diag.dataDir', {}, this._locale)}: ${this._diagnostics.dataDir}`));
        }

        const consoleEl = el('div', 'ai-pet-log-console');
        const logs = Array.isArray(this._diagnostics?.logs) ? this._diagnostics.logs : [];
        if (!logs.length) {
            consoleEl.appendChild(el('div', 'ai-pet-log-empty',
                this._loadingDiagnostics ? this._L('加载日志中…', 'Loading logs…') : this._L('暂无诊断日志记录。', 'No diagnostic logs yet.')));
        } else {
            for (const entry of [...logs].reverse()) {
                const row = el('div', `ai-pet-log-line is-${entry.level || 'info'}`);
                const ts = typeof entry.ts === 'string' && entry.ts.length >= 19
                    ? entry.ts.slice(11, 19)
                    : '';
                const head = el('span', 'ai-pet-log-meta', `[${ts}] [${String(entry.level || 'info').toUpperCase()}] [${entry.source || 'app'}] `);
                const msg = el('span', 'ai-pet-log-msg', entry.message || '');
                row.appendChild(head);
                row.appendChild(msg);
                consoleEl.appendChild(row);
            }
        }
        diagSection.appendChild(consoleEl);
        container.appendChild(diagSection);
    }

    async _refreshDiagnostics() {
        if (this._loadingDiagnostics || typeof this._api.getDiagnostics !== 'function')
            return;
        this._loadingDiagnostics = true;
        if (this._open && this._activeTab === 'hooks')
            this._renderBody();
        try {
            const diag = await this._api.getDiagnostics();
            if (diag && typeof diag === 'object') {
                this._diagnostics = diag;
                if (Array.isArray(diag.cliDetection))
                    this._cliDetection = diag.cliDetection;
                if (Number.isSafeInteger(diag.hookPort))
                    this._hookPort = diag.hookPort;
                else if (diag.hookPort === null)
                    this._hookPort = null;
            }
        } catch (error) {
            console.error('[settingsPanel] Failed to fetch diagnostics:', error);
        } finally {
            this._loadingDiagnostics = false;
            if (this._open && this._activeTab === 'hooks')
                this._renderBody();
        }
    }

    _formatDiagnosticReport() {
        const lines = [
            `AI Pet v${this._appVersion}`,
            `Locale: ${this._locale} | TimeZone: ${this._uiState.timeZone ?? 'auto'}`,
            `Hook Port: ${this._diagnostics?.hookPort ?? this._hookPort ?? 'stopped'}`,
            `Data Dir: ${this._diagnostics?.dataDir ?? 'unknown'}`,
            '--- Logs ---',
        ];
        for (const entry of this._diagnostics?.logs ?? []) {
            lines.push(`${entry.ts ?? ''} [${entry.level ?? 'info'}] [${entry.source ?? 'app'}] ${entry.message ?? ''}`);
        }
        return lines.join('\n');
    }

    _createSelectRow({ label, value, options, onChange }) {
        const row = el('div', 'ai-pet-settings-row');
        const labelEl = el('label', 'ai-pet-settings-label', label);
        const select = document.createElement('select');
        select.className = 'ai-pet-select';
        for (const opt of options) {
            const optionEl = document.createElement('option');
            optionEl.value = opt.value;
            optionEl.textContent = opt.label;
            if (opt.value === value)
                optionEl.selected = true;
            select.appendChild(optionEl);
        }
        select.addEventListener('change', () => onChange(select.value));
        row.appendChild(labelEl);
        row.appendChild(select);
        return row;
    }

    _createSliderRow({ label, min, max, step, value, formatValue, onInput, onCommit }) {
        const row = el('div', 'ai-pet-settings-slider-row');
        const top = el('div', 'ai-pet-settings-slider-top');
        const labelEl = el('span', 'ai-pet-settings-label', label);
        const valueEl = el('span', 'ai-pet-settings-value', formatValue(value));
        top.appendChild(labelEl);
        top.appendChild(valueEl);

        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'ai-pet-slider';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(value);

        input.addEventListener('input', () => {
            const num = Number(input.value);
            valueEl.textContent = formatValue(num);
            if (onInput)
                onInput(num);
        });
        input.addEventListener('change', () => {
            const num = Number(input.value);
            valueEl.textContent = formatValue(num);
            if (onCommit)
                onCommit(num);
        });

        row.appendChild(top);
        row.appendChild(input);
        return row;
    }

    _createToggleRow({ label, checked, onChange }) {
        const row = el('label', 'ai-pet-toggle-row');
        const text = el('span', 'ai-pet-toggle-label', label);
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.className = 'ai-pet-checkbox';
        input.checked = Boolean(checked);
        input.addEventListener('change', () => onChange(input.checked));
        row.appendChild(text);
        row.appendChild(input);
        return row;
    }

    destroy() {
        for (const timer of this._copyTimers)
            clearTimeout(timer);
        this._copyTimers.clear();
        this.element.replaceChildren();
        this.element.remove();
    }
}
