import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
    FullscreenWatcher,
    buildPowerShellScript,
} from '../electron/fullscreenWatcher.js';
import {
    DEFAULT_COOLDOWNS_MS,
    NotificationManager,
} from '../electron/notifications.js';
import {
    checkForUpdates,
    compareSemver,
} from '../electron/updater.js';
import {
    syncMonorepoAssets,
    verifyMonorepoAssets,
} from '../scripts/sync-monorepo.js';

function createMockNotificationClass({ supported = true } = {}) {
    const shown = [];
    class MockNotification {
        static isSupported() {
            return supported;
        }
        constructor(options) {
            this.options = options;
            this.shown = false;
        }
        show() {
            this.shown = true;
            shown.push(this.options);
        }
    }
    return { MockNotification, shown };
}

function makeProvider(id, fiveHour, weekly, extra = {}) {
    return {
        id,
        label: id === 'codex' ? 'Codex' : 'Antigravity',
        status: 'ok',
        error: null,
        planType: 'pro',
        windows: [
            {
                id: 'primary',
                label: id === 'codex' ? 'Primary' : 'Gemini 5h',
                usedPercent: 100 - fiveHour,
                remainingPercent: fiveHour,
                windowDurationMins: 300,
                resetsAt: null,
            },
            {
                id: 'secondary',
                label: id === 'codex' ? 'Secondary' : 'Gemini Weekly',
                usedPercent: 100 - weekly,
                remainingPercent: weekly,
                windowDurationMins: 10080,
                resetsAt: null,
            },
        ],
        ...extra,
    };
}

test('NotificationManager gracefully no-ops when Notification is unsupported or missing', () => {
    const { MockNotification, shown } = createMockNotificationClass({ supported: false });
    const unsupported = new NotificationManager({ Notification: MockNotification });
    assert.equal(unsupported.isSupported(), false);
    assert.equal(unsupported.handleAgentActivity({ type: 'completed', providerId: 'codex' }), null);
    assert.equal(shown.length, 0);

    const missing = new NotificationManager({ Notification: null });
    assert.equal(missing.isSupported(), false);
    assert.deepEqual(
        missing.handleQuotaTransition([makeProvider('codex', 0, 50)], [makeProvider('codex', 100, 100)]),
        [],
    );
});

test('NotificationManager handles quota transitions and enforces per-(type, provider) cooldowns', () => {
    let clock = 1_700_000_000_000;
    const { MockNotification, shown } = createMockNotificationClass({ supported: true });
    const manager = new NotificationManager({
        Notification: MockNotification,
        now: () => clock,
    });

    // 1. Depleted -> Idle recovery
    const recovered = manager.handleQuotaTransition(
        [makeProvider('codex', 0, 50)],
        [makeProvider('codex', 100, 90)],
    );
    assert.equal(recovered.length, 1);
    assert.equal(recovered[0].type, 'quota_recovered');
    assert.equal(shown.length, 1);

    // 2. Idle -> Low drop
    const low1 = manager.handleQuotaTransition(
        [makeProvider('codex', 80, 90)],
        [makeProvider('codex', 15, 90)],
        { lowThreshold: 25 },
    );
    assert.equal(low1.length, 1);
    assert.equal(low1[0].type, 'low_quota');
    assert.match(low1[0].body, /15%/);

    // Within 30-min cooldown -> suppressed for codex, allowed for antigravity
    clock += 5 * 60 * 1000;
    const lowSuppressed = manager.handleQuotaTransition(
        [makeProvider('codex', 80, 90), makeProvider('antigravity', 80, 90)],
        [makeProvider('codex', 10, 90), makeProvider('antigravity', 12, 90)],
        { lowThreshold: 25 },
    );
    assert.equal(lowSuppressed.length, 1);
    assert.equal(lowSuppressed[0].providerId, 'antigravity');

    // After 30-min cooldown -> fires again for codex
    clock += DEFAULT_COOLDOWNS_MS.low_quota;
    const lowAgain = manager.handleQuotaTransition(
        [makeProvider('codex', 80, 90)],
        [makeProvider('codex', 18, 90)],
        { lowThreshold: 25 },
    );
    assert.equal(lowAgain.length, 1);
    assert.equal(lowAgain[0].providerId, 'codex');

    // 3. Urgent Codex reset card (<72h) with 6h cooldown
    const nowSec = Math.floor(clock / 1000);
    const urgentCardProvider = makeProvider('codex', 80, 80, {
        resetCards: {
            count: 2,
            nearestExpiresAt: nowSec + 24 * 3600,
            expiringSoon: true,
            expirations: [nowSec + 24 * 3600],
        },
    });
    const urgent1 = manager.handleQuotaTransition([], [urgentCardProvider]);
    assert.equal(urgent1.length, 1);
    assert.equal(urgent1[0].type, 'reset_card_expiring');

    // Suppressed inside 6h cooldown
    clock += 2 * 60 * 60 * 1000;
    const urgentSuppressed = manager.handleQuotaTransition([], [urgentCardProvider]);
    assert.equal(urgentSuppressed.length, 0);

    // Fires again after 6h cooldown
    clock += DEFAULT_COOLDOWNS_MS.reset_card_expiring;
    const urgent2 = manager.handleQuotaTransition([], [urgentCardProvider]);
    assert.equal(urgent2.length, 1);
});

test('NotificationManager handles agent activity alerts, locale switching, and enabled toggle', () => {
    let clock = 1_700_000_000_000;
    const { MockNotification, shown } = createMockNotificationClass({ supported: true });
    const manager = new NotificationManager({
        Notification: MockNotification,
        locale: 'zh-CN',
        now: () => clock,
    });

    const approval = manager.handleAgentActivity({
        type: 'waiting_approval',
        providerId: 'codex',
        summary: 'git push',
    });
    assert.ok(approval);
    assert.match(approval.title, /需要你的权限确认/);

    // Duplicate inside 10s cooldown is suppressed
    clock += 3000;
    assert.equal(
        manager.handleAgentActivity({ type: 'waiting_approval', providerId: 'codex' }),
        null,
    );

    // Different event type ("completed") is allowed immediately
    const done = manager.handleAgentActivity({ type: 'completed', providerId: 'codex' });
    assert.ok(done);
    assert.match(done.title, /任务已完成/);

    // Unrelated activity state is ignored
    assert.equal(manager.handleAgentActivity({ type: 'thinking', providerId: 'codex' }), null);

    // English locale after cooldown
    clock += DEFAULT_COOLDOWNS_MS.completed;
    manager.setLocale('en-US');
    const doneEn = manager.handleAgentActivity({ type: 'completed', providerId: 'codex' });
    assert.ok(doneEn);
    assert.match(doneEn.title, /Task Completed/i);

    // Disabled suppresses all notifications
    clock += DEFAULT_COOLDOWNS_MS.completed;
    manager.setEnabled(false);
    assert.equal(manager.handleAgentActivity({ type: 'completed', providerId: 'codex' }), null);
    assert.equal(shown.length, 3);
});

test('FullscreenWatcher is a no-op on non-win32 platforms', () => {
    const watcher = new FullscreenWatcher({
        platform: 'linux',
        enabled: true,
        probeFn: async () => true,
    });
    assert.equal(watcher.start(), false);
    assert.equal(watcher.running, false);
    watcher.stop();
});

test('FullscreenWatcher emits change only on state transitions and cleans up on stop', async () => {
    const sequence = [false, true, true, false];
    let idx = 0;
    const changes = [];
    const watcher = new FullscreenWatcher({
        platform: 'win32',
        enabled: true,
        intervalMs: 250,
        probeFn: async () => sequence[Math.min(idx++, sequence.length - 1)],
    });
    watcher.on('change', (val) => changes.push(val));

    // Drive _pollOnce deterministically
    watcher._running = true;
    await watcher._pollOnce(); // false -> false (no event)
    await watcher._pollOnce(); // false -> true (emit true)
    await watcher._pollOnce(); // true -> true (no event)
    await watcher._pollOnce(); // true -> false (emit false)
    watcher.stop();

    assert.deepEqual(changes, [true, false]);
    assert.equal(watcher.running, false);

    // Disabling while fullscreen emits false and stops watcher
    const watcher2 = new FullscreenWatcher({
        platform: 'win32',
        enabled: true,
        probeFn: async () => true,
    });
    const changes2 = [];
    watcher2.on('change', (val) => changes2.push(val));
    watcher2._running = true;
    await watcher2._pollOnce();
    assert.equal(watcher2.isFullscreen, true);
    watcher2.setEnabled(false);
    assert.equal(watcher2.isFullscreen, false);
    assert.deepEqual(changes2, [true, false]);
});

test('FullscreenWatcher kills spawned worker cleanly on stop and builds Win32 probe script', () => {
    const script = buildPowerShellScript(4242);
    assert.match(script, /GetForegroundWindow/);
    assert.match(script, /GetWindowRect/);
    assert.match(script, /MonitorFromWindow/);
    assert.match(script, /Progman/);
    assert.match(script, /WorkerW/);
    assert.match(script, /Shell_TrayWnd/);
    assert.match(script, /4242/);

    let killed = false;
    const fakeChild = new EventEmitter();
    fakeChild.killed = false;
    fakeChild.exitCode = null;
    fakeChild.stdout = new EventEmitter();
    fakeChild.stdin = {
        destroyed: false,
        write() {},
        end() {},
    };
    fakeChild.kill = () => {
        killed = true;
        fakeChild.killed = true;
    };

    const watcher = new FullscreenWatcher({
        platform: 'win32',
        enabled: true,
        spawnImpl: () => fakeChild,
    });
    watcher.start();
    // Kick off worker creation synchronously
    watcher._runProbe();
    watcher.stop();
    assert.equal(killed, true);
});

test('compareSemver orders versions, v-prefixes, and prereleases correctly', () => {
    assert.equal(compareSemver('v1.2.3', '1.2.3'), 0);
    assert.equal(compareSemver('1.2.4', '1.2.3'), 1);
    assert.equal(compareSemver('1.2.3', '1.3.0'), -1);
    assert.equal(compareSemver('2.0.0', '1.9.9'), 1);
    assert.equal(compareSemver('1.2.0', '1.2.0-beta.1'), 1);
    assert.equal(compareSemver('1.2.0-beta.2', '1.2.0-beta.10'), -1);
    assert.equal(compareSemver('1.2.3+build.1', '1.2.3+build.2'), 0);
});

test('checkForUpdates handles newer release, up-to-date release, HTTP error, and timeout', async () => {
    const mockFetchNewer = async (url) => {
        assert.equal(url, 'https://api.github.com/repos/owner/repo/releases/latest');
        return {
            ok: true,
            status: 200,
            async json() {
                return {
                    tag_name: 'v1.4.0',
                    html_url: 'https://github.com/owner/repo/releases/tag/v1.4.0',
                    published_at: '2026-12-26T00:00:00Z',
                    body: 'Release notes here',
                    assets: [
                        {
                            name: 'ai-pet-setup.exe',
                            size: 123456,
                            browser_download_url: 'https://github.com/owner/repo/releases/download/v1.4.0/ai-pet-setup.exe',
                            content_type: 'application/octet-stream',
                        },
                    ],
                };
            },
        };
    };

    const newer = await checkForUpdates({
        currentVersion: '1.0.0',
        repo: 'owner/repo',
        fetchImpl: mockFetchNewer,
    });
    assert.equal(newer.ok, true);
    assert.equal(newer.updateAvailable, true);
    assert.equal(newer.latestVersion, '1.4.0');
    assert.equal(newer.assets.length, 1);
    assert.equal(newer.assets[0].name, 'ai-pet-setup.exe');

    const current = await checkForUpdates({
        currentVersion: '1.4.0',
        repo: 'owner/repo',
        fetchImpl: mockFetchNewer,
    });
    assert.equal(current.ok, true);
    assert.equal(current.updateAvailable, false);

    const notFound = await checkForUpdates({
        currentVersion: '1.0.0',
        repo: 'owner/repo',
        fetchImpl: async () => ({ ok: false, status: 404 }),
    });
    assert.equal(notFound.ok, false);
    assert.equal(notFound.updateAvailable, false);
    assert.match(notFound.error, /404/);

    const timedOut = await checkForUpdates({
        currentVersion: '1.0.0',
        repo: 'owner/repo',
        timeoutMs: 25,
        fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
                const err = new Error('aborted');
                err.name = 'AbortError';
                reject(err);
            });
        }),
    });
    assert.equal(timedOut.ok, false);
    assert.match(timedOut.error, /timed out/i);
});

test('sync-monorepo verifies real repo assets and repairs mismatches in temp dirs', () => {
    const repoCheck = verifyMonorepoAssets();
    assert.equal(repoCheck.ok, true);
    assert.ok(repoCheck.checkedCount >= 40);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-monorepo-'));
    try {
        const rootDir = path.join(tmp, 'root');
        const linuxDir = path.join(tmp, 'linux');
        fs.mkdirSync(path.join(rootDir, 'codex'), { recursive: true });
        fs.mkdirSync(path.join(rootDir, 'antigravity'), { recursive: true });
        fs.mkdirSync(path.join(linuxDir, 'codex'), { recursive: true });
        fs.mkdirSync(path.join(linuxDir, 'antigravity'), { recursive: true });

        fs.writeFileSync(path.join(rootDir, 'rig.json'), '{"v":1}\n');
        fs.writeFileSync(path.join(rootDir, 'codex', 'a.png'), Buffer.from([1, 2, 3]));
        fs.writeFileSync(path.join(rootDir, 'antigravity', 'b.png'), Buffer.from([4, 5, 6]));

        fs.writeFileSync(path.join(linuxDir, 'rig.json'), '{"v":0}\n');
        fs.writeFileSync(path.join(linuxDir, 'codex', 'stale.png'), Buffer.from([9]));

        const before = verifyMonorepoAssets({ rootAssetsDir: rootDir, linuxAssetsDir: linuxDir });
        assert.equal(before.ok, false);
        assert.deepEqual(before.mismatches, ['rig.json']);
        assert.deepEqual(before.missingInLinux, ['codex/a.png', 'antigravity/b.png']);
        assert.deepEqual(before.extraInLinux, ['codex/stale.png']);

        const synced = syncMonorepoAssets({ rootAssetsDir: rootDir, linuxAssetsDir: linuxDir });
        assert.equal(synced.copiedCount, 3);
        assert.equal(synced.removedCount, 1);
        assert.equal(synced.verification.ok, true);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
