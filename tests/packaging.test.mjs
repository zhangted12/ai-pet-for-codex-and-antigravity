import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
    isAllowedExternalUrl,
    resolveAppProtocolPath,
} from '../electron/utils.js';
import { PetSprite } from '../src/renderer/petSprite.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WINDOWS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WINDOWS_DIR, '..');
const LINUX_ASSETS_DIR = path.join(REPO_ROOT, 'extension', 'ai-pet@local', 'assets');
const WIN_ASSETS_DIR = path.join(WINDOWS_DIR, 'assets');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function collectFiles(dir, predicate, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'packages')
            continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory())
            collectFiles(full, predicate, out);
        else if (predicate(full))
            out.push(full);
    }
    return out.sort();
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
        // Tray PNG check
        const pngPath = path.join(iconsDir, `tray-${flavor}.png`);
        assert.ok(fs.existsSync(pngPath), `Missing ${pngPath}`);
        const pngBuf = fs.readFileSync(pngPath);
        assert.ok(pngBuf.length > 100);
        assert.ok(pngBuf.subarray(0, 8).equals(PNG_SIG), `tray-${flavor}.png must have PNG signature`);
        const pngW = pngBuf.readUInt32BE(16);
        const pngH = pngBuf.readUInt32BE(20);
        assert.equal(pngW, 64);
        assert.equal(pngH, 64);

        // Windows ICO binary header & directory entry check
        const icoPath = path.join(iconsDir, `app-${flavor}.ico`);
        assert.ok(fs.existsSync(icoPath), `Missing ${icoPath}`);
        const ico = fs.readFileSync(icoPath);
        assert.ok(ico.length > 6 + 16);
        assert.equal(ico.readUInt16LE(0), 0, 'ICO reserved field must be 0');
        assert.equal(ico.readUInt16LE(2), 1, 'ICO type field must be 1 (ICON)');
        const count = ico.readUInt16LE(4);
        assert.ok(count >= 1, `app-${flavor}.ico must contain at least 1 icon image`);

        for (let i = 0; i < count; i += 1) {
            const entryOffset = 6 + i * 16;
            const width = ico[entryOffset] === 0 ? 256 : ico[entryOffset];
            const height = ico[entryOffset + 1] === 0 ? 256 : ico[entryOffset + 1];
            const bpp = ico.readUInt16LE(entryOffset + 6);
            const bytesInRes = ico.readUInt32LE(entryOffset + 8);
            const imageOffset = ico.readUInt32LE(entryOffset + 12);
            assert.equal(width, height, 'ICO entry must be square');
            assert.equal(bpp, 32, 'ICO entry must be 32bpp');
            assert.ok(imageOffset + bytesInRes <= ico.length, 'ICO payload must stay within file bounds');
            const payload = ico.subarray(imageOffset, imageOffset + bytesInRes);
            if (width >= 256) {
                assert.ok(payload.subarray(0, 8).equals(PNG_SIG), '256px ICO frame must be embedded PNG');
            } else {
                assert.equal(payload.readUInt32LE(0), 40, 'BMP DIB frame must start with 40-byte BITMAPINFOHEADER');
                assert.equal(payload.readInt32LE(4), width);
                assert.equal(payload.readInt32LE(8), height * 2);
            }
        }
    }
});

test('windows/package.json defines ESM, zero runtime deps, and all required 3-flavor scripts', () => {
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

test('electron/utils.js enforces app:// path-traversal protection and https://-only openExternal', () => {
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
});

test('node --check succeeds on every .js/.cjs/.mjs file under windows/ and zero GNOME imports remain', () => {
    const files = collectFiles(WINDOWS_DIR, f => /\.(?:js|cjs|mjs)$/.test(f));
    assert.ok(files.length >= 20, `Expected at least 20 JS files under windows/, found ${files.length}`);

    for (const file of files) {
        execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
        if (!file.endsWith('.test.mjs')) {
            const content = fs.readFileSync(file, 'utf8');
            assert.doesNotMatch(content, /gi:\/\/|resource:\/\/\/org\/gnome\//, `GNOME import found in ${file}`);
        }
    }
});

test('PetSprite implements full behavior contract with windows/assets/rig.json', () => {
    const rig = JSON.parse(fs.readFileSync(path.join(WIN_ASSETS_DIR, 'rig.json'), 'utf8'));

    // Minimal DOM stub to instantiate PetSprite in Node.js and verify every contract method
    const makeEl = tag => ({
        tagName: tag.toUpperCase(),
        className: '',
        tabIndex: 0,
        dataset: {},
        style: {},
        children: [],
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
        remove() {},
    });

    const prevDocument = globalThis.document;
    globalThis.document = { createElement: makeEl };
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
