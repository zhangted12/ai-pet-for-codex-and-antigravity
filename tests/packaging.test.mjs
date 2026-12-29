import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
    buildManualResetMenuItems,
    isAllowedExternalUrl,
    resolveAppProtocolPath,
} from '../electron/utils.js';
import { FLAVORS } from '../src/shared/flavors.js';
import { visibleEvents } from '../src/shared/resetLines.js';
import { PetSprite } from '../src/renderer/petSprite.js';
import { QuotaDetails } from '../src/renderer/quotaView.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WINDOWS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WINDOWS_DIR, '..');
const LINUX_ASSETS_DIR = path.join(REPO_ROOT, 'extension', 'ai-pet@local', 'assets');
const WIN_ASSETS_DIR = path.join(WINDOWS_DIR, 'assets');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function collectFiles(dir, predicate, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'windows' || entry.name === '.git')
            continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory())
            collectFiles(full, predicate, out);
        else if (predicate(full))
            out.push(full);
    }
    return out.sort();
}

function createDomStub() {
    const makeEl = tag => {
        const el = {
            tagName: tag.toUpperCase(),
            type: '',
            className: '',
            textContent: '',
            hidden: false,
            tabIndex: 0,
            dataset: {},
            style: {},
            children: [],
            listeners: new Map(),
            classList: {
                _set: new Set(),
                toggle(name, force) {
                    if (force === undefined) {
                        if (this._set.has(name)) this._set.delete(name);
                        else this._set.add(name);
                    } else if (force) {
                        this._set.add(name);
                    } else {
                        this._set.delete(name);
                    }
                },
                add(name) { this._set.add(name); },
                remove(name) { this._set.delete(name); },
                contains(name) { return this._set.has(name); },
            },
            setAttribute() {},
            appendChild(child) { this.children.push(child); return child; },
            replaceChildren(...nodes) { this.children = [...nodes]; },
            addEventListener(type, fn) {
                const list = this.listeners.get(type) ?? [];
                list.push(fn);
                this.listeners.set(type, list);
            },
            click() {
                for (const fn of this.listeners.get('click') ?? [])
                    fn();
            },
            remove() {},
        };
        return el;
    };
    return { createElement: makeEl };
}

test('assets/rig.json and all codex & antigravity PNGs are valid (and match Linux assets when present)', () => {
    const winRigPath = path.join(WIN_ASSETS_DIR, 'rig.json');
    const linuxRigPath = path.join(LINUX_ASSETS_DIR, 'rig.json');
    const hasLinuxAssets = fs.existsSync(linuxRigPath);
    assert.ok(fs.existsSync(winRigPath), 'assets/rig.json must exist');

    const winRig = JSON.parse(fs.readFileSync(winRigPath, 'utf8'));
    if (hasLinuxAssets) {
        const linuxRig = JSON.parse(fs.readFileSync(linuxRigPath, 'utf8'));
        assert.deepEqual(winRig, linuxRig);
    }
    assert.ok(winRig.codex && winRig.antigravity);

    for (const pet of ['codex', 'antigravity']) {
        const actual = fs.readdirSync(path.join(WIN_ASSETS_DIR, pet))
            .filter(name => name.endsWith('.png')).sort();
        assert.ok(actual.length > 0, `${pet} must contain PNG assets`);
        if (hasLinuxAssets) {
            const expected = fs.readdirSync(path.join(LINUX_ASSETS_DIR, pet))
                .filter(name => name.endsWith('.png')).sort();
            assert.deepEqual(actual, expected, `${pet} PNGs must match source extension assets`);
        }
        for (const name of actual) {
            const buf = fs.readFileSync(path.join(WIN_ASSETS_DIR, pet, name));
            assert.ok(buf.subarray(0, 8).equals(PNG_SIG), `${pet}/${name} must be a valid PNG`);
        }
    }
});

test('flavor icons have valid PNG and multi-resolution Windows ICO binary headers', () => {
    const iconsDir = path.join(WIN_ASSETS_DIR, 'icons');

    for (const flavor of ['gpt', 'gemini', 'both']) {
        const pngPath = path.join(iconsDir, `tray-${flavor}.png`);
        assert.ok(fs.existsSync(pngPath), `Missing ${pngPath}`);
        const pngBuf = fs.readFileSync(pngPath);
        assert.ok(pngBuf.length > 100);
        assert.ok(pngBuf.subarray(0, 8).equals(PNG_SIG), `tray-${flavor}.png must have PNG signature`);
        assert.equal(pngBuf.readUInt32BE(16), 64);
        assert.equal(pngBuf.readUInt32BE(20), 64);

        const icoPath = path.join(iconsDir, `app-${flavor}.ico`);
        assert.ok(fs.existsSync(icoPath), `Missing ${icoPath}`);
        const ico = fs.readFileSync(icoPath);
        assert.ok(ico.length > 6 + 16);
        assert.equal(ico.readUInt16LE(0), 0);
        assert.equal(ico.readUInt16LE(2), 1);
        const count = ico.readUInt16LE(4);
        assert.ok(count >= 1);

        for (let i = 0; i < count; i += 1) {
            const entryOffset = 6 + i * 16;
            const width = ico[entryOffset] === 0 ? 256 : ico[entryOffset];
            const height = ico[entryOffset + 1] === 0 ? 256 : ico[entryOffset + 1];
            const bpp = ico.readUInt16LE(entryOffset + 6);
            const bytesInRes = ico.readUInt32LE(entryOffset + 8);
            const imageOffset = ico.readUInt32LE(entryOffset + 12);
            assert.equal(width, height);
            assert.equal(bpp, 32);
            assert.ok(imageOffset + bytesInRes <= ico.length);
            const payload = ico.subarray(imageOffset, imageOffset + bytesInRes);
            if (width >= 256) {
                assert.ok(payload.subarray(0, 8).equals(PNG_SIG));
            } else {
                assert.equal(payload.readUInt32LE(0), 40);
                assert.equal(payload.readInt32LE(4), width);
                assert.equal(payload.readInt32LE(8), height * 2);
            }
        }
    }
});

test('package.json defines ESM, zero runtime deps, and all required 3-flavor scripts', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(WINDOWS_DIR, 'package.json'), 'utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.main, 'electron/main.js');
    assert.equal(pkg.private, true);
    assert.equal(pkg.dependencies, undefined, 'Must have zero runtime dependencies');
    assert.ok(pkg.devDependencies?.electron);
    assert.ok(pkg.devDependencies?.['electron-builder']);

    for (const script of [
        'sync-assets',
        'dev:gpt',
        'dev:gemini',
        'dev:both',
        'build:gpt',
        'build:gemini',
        'build:both',
        'build:all',
        'test',
    ]) {
        assert.equal(typeof pkg.scripts?.[script], 'string', `Missing npm script "${script}"`);
    }
});

test('electron/utils.js enforces app:// path-traversal protection, https://-only openExternal, and tray manual reset menu items', () => {
    const okHtml = resolveAppProtocolPath('app://local/src/renderer/index.html', WINDOWS_DIR);
    assert.equal(okHtml.ok, true);
    assert.equal(okHtml.filePath, path.join(WINDOWS_DIR, 'src', 'renderer', 'index.html'));

    const okAsset = resolveAppProtocolPath('app://local/assets/codex/body_idle.png', WINDOWS_DIR);
    assert.equal(okAsset.ok, true);

    for (const badUrl of [
        'app://evil/src/renderer/index.html',
        'file:///etc/passwd',
        'app://local/../README.md',
        'app://local/src/../../package.json',
        'app://local/src/%2e%2e/%2e%2e/package.json',
        'app://local/electron/main.js',
        'app://local/package.json',
        'app://local/src/renderer/app.js%00.png',
        'app://local/src\\renderer\\app.js',
    ]) {
        assert.equal(resolveAppProtocolPath(badUrl, WINDOWS_DIR).ok, false, `Must reject ${badUrl}`);
    }

    assert.equal(isAllowedExternalUrl('https://x.com/thsottiaux/status/123'), true);
    for (const badExt of [
        'http://x.com/thsottiaux/status/123',
        'file:///C:/Windows/System32/cmd.exe',
        'javascript:alert(1)',
        'cmd.exe',
        '',
        null,
    ]) {
        assert.equal(isAllowedExternalUrl(badExt), false, `Must reject external URL ${badExt}`);
    }

    // buildManualResetMenuItems across gpt, gemini, and both flavors
    const now = 1_798_000_000;
    const calls = [];
    const onConfirm = (id, undo) => calls.push([id, undo]);
    const activeManual = { id: 'm1', manual: true, at: now, expires: now + 86400, phase: 'just_reset_24h' };

    const gptInactive = buildManualResetMenuItems(FLAVORS.gpt, {}, { visibleEvents, onConfirm, now: now * 1000 });
    assert.deepEqual(gptInactive.map(i => i.label), ['确认 Codex 官方非定期重置']);
    gptInactive[0].click();
    assert.deepEqual(calls.at(-1), ['codex', false]);

    const geminiActive = buildManualResetMenuItems(
        FLAVORS.gemini,
        { antigravity: { events: [activeManual] } },
        { visibleEvents, onConfirm, now: now * 1000 },
    );
    assert.deepEqual(geminiActive.map(i => i.label), ['再次确认 Gemini 官方非定期重置', '撤销 Gemini 手动重置标记']);
    geminiActive[0].click();
    assert.deepEqual(calls.at(-1), ['antigravity', false]);
    geminiActive[1].click();
    assert.deepEqual(calls.at(-1), ['antigravity', true]);

    const bothMixed = buildManualResetMenuItems(
        FLAVORS.both,
        { codex: { events: [activeManual] }, antigravity: { events: [] } },
        { visibleEvents, onConfirm, now: now * 1000 },
    );
    assert.deepEqual(bothMixed.map(i => i.label), [
        '再次确认 Codex 官方非定期重置',
        '撤销 Codex 手动重置标记',
        '确认 Gemini 官方非定期重置',
    ]);
});

test('node --check succeeds on every tracked .js/.cjs/.mjs file and zero GNOME imports remain', () => {
    const files = collectFiles(WINDOWS_DIR, f => /\.(?:js|cjs|mjs)$/.test(f));
    assert.ok(files.length >= 20, `Expected at least 20 JS files, found ${files.length}`);

    for (const file of files) {
        execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
        if (!file.endsWith('.test.mjs')) {
            const content = fs.readFileSync(file, 'utf8');
            assert.doesNotMatch(content, /gi:\/\/|resource:\/\/\/org\/gnome\//, `GNOME import found in ${file}`);
        }
    }
});

test('QuotaDetails renders fd27d02 reset tones, links, and always-available Confirm/Undo controls', () => {
    const prevDocument = globalThis.document;
    globalThis.document = createDomStub();
    try {
        const confirmedCalls = [];
        const openedUrls = [];
        const details = new QuotaDetails({
            confirmReset: (id, undo) => confirmedCalls.push([id, undo]),
            openExternal: url => openedUrls.push(url),
        });

        const nowSec = 1_798_000_000;
        const providers = [{
            id: 'codex',
            label: 'Codex',
            status: 'ok',
            error: null,
            planType: 'plus',
            windows: [],
        }];
        details.render(providers);

        // Even with NO public signals, Confirm button is always available and Undo is absent
        details.updateResets({ codex: { events: [], source_status: { sources: ['test'], errors: [] } } });
        details.tick(nowSec * 1000);
        const linksEl = details.element.children.find(c => c.className === 'ai-pet-quota-links');
        const controls0 = linksEl.children.find(c => c.className === 'ai-pet-reset-controls');
        assert.ok(controls0, 'Confirm control row must always render');
        assert.equal(controls0.children.length, 1);
        assert.equal(controls0.children[0].textContent, '确认 Codex 官方非定期重置');
        controls0.children[0].click();
        assert.deepEqual(confirmedCalls.at(-1), ['codex', false]);

        // Render manual (blue, no link) + upcoming_7d (yellow link) + pending confirmed (red link)
        const manualEv = { id: 'm1', manual: true, at: nowSec, expires: nowSec + 86400, phase: 'just_reset_24h' };
        const planEv = {
            id: 'p1', posts: ['p1'], url: 'https://x.com/thsottiaux/status/1',
            at: nowSec + 90000, expires: nowSec + 176400, stage: 'planned', phase: 'upcoming_7d',
        };
        const redEv = {
            id: 'r1', posts: ['r1'], url: 'https://x.com/thsottiaux/status/2',
            at: nowSec - 60, expires: nowSec + 86340, stage: 'confirmed', phase: 'pending',
        };
        details.updateResets({
            codex: {
                events: [manualEv, planEv, redEv],
                handled: [],
                source_status: { sources: ['test'], errors: [] },
            },
        });
        details.tick(nowSec * 1000);

        const manualLabel = linksEl.children.find(c => c.classList.contains('is-reset-manual'));
        assert.ok(manualLabel && manualLabel.textContent.startsWith('手动已确认非定期重置 · 剩余'));

        const linkButtons = linksEl.children.filter(c => c.className === 'ai-pet-quota-link-btn');
        assert.equal(linkButtons.length, 2);
        assert.ok(linkButtons[0].children[0].classList.contains('is-reset-upcoming'));
        assert.ok(linkButtons[1].children[0].classList.contains('is-reset-pending'));
        assert.ok(linkButtons[1].children[0].textContent.includes('信源已确认重置 · 请核对 ↗'));
        linkButtons[1].click();
        assert.equal(openedUrls.at(-1), 'https://x.com/thsottiaux/status/2');

        const controlsActive = linksEl.children.find(c => c.className === 'ai-pet-reset-controls');
        assert.equal(controlsActive.children.length, 2);
        assert.equal(controlsActive.children[0].textContent, '再次确认 Codex 官方非定期重置');
        assert.equal(controlsActive.children[1].textContent, '撤销');
        controlsActive.children[1].click();
        assert.deepEqual(confirmedCalls.at(-1), ['codex', true]);

        details.destroy();
    } finally {
        if (prevDocument === undefined)
            delete globalThis.document;
        else
            globalThis.document = prevDocument;
    }
});

test('PetSprite implements full behavior contract with assets/rig.json', () => {
    const rig = JSON.parse(fs.readFileSync(path.join(WIN_ASSETS_DIR, 'rig.json'), 'utf8'));
    const prevDocument = globalThis.document;
    globalThis.document = createDomStub();
    try {
        for (const id of ['codex', 'antigravity']) {
            const sprite = new PetSprite(id, { size: 104, joints: rig[id] });
            assert.equal(sprite.id, id);
            assert.equal(sprite.size, 104);
            assert.equal(sprite.getSize(), 104);
            assert.equal(sprite.visible, true);
            assert.equal(sprite.mood, 'error');

            sprite.setPosition(120, 340);
            assert.deepEqual(sprite.getPosition(), { x: 120, y: 340 });

            sprite.setTranslation(5, -10);
            assert.deepEqual(sprite.getTranslation(), { x: 5, y: -10 });

            sprite.setMood('idle');
            assert.equal(sprite.mood, 'idle');

            sprite.setFacing(1);
            sprite.setWalking(true, 1, false);
            sprite.setPassing(true);
            sprite.setPassing(false);
            sprite.setWalking(false, 0, false);

            const line = sprite.headpat(85);
            assert.equal(typeof line, 'string');
            assert.ok(line.length > 0);

            sprite.setReaction('happy', 100);
            sprite.setReaction('jealous', 100);
            sprite.setReaction('nod', 100, 1);
            sprite.setReaction('celebrate', 100);
            sprite.nudge(8, 200);
            sprite.setDragging(true);
            sprite.setDragTilt(6);
            sprite.setDragging(false);
            sprite.land();
            sprite.clearAction();
            sprite.setSize(128);
            assert.equal(sprite.size, 128);
            sprite.setVisible(false);
            assert.equal(sprite.visible, false);
            sprite.destroy();
        }
    } finally {
        if (prevDocument === undefined)
            delete globalThis.document;
        else
            globalThis.document = prevDocument;
    }
});
