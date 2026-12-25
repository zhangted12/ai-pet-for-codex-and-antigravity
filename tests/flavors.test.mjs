import assert from 'node:assert/strict';
import test from 'node:test';

import { FLAVOR_IDS, FLAVORS, resolveFlavor } from '../src/shared/flavors.js';
import { createBuilderConfig } from '../scripts/build-flavor.js';
import { getPreviewPresets, resolveRuntimeFlavor } from '../electron/utils.js';

test('FLAVOR_IDS and FLAVORS define distinct gpt, gemini, and both editions', () => {
    assert.deepEqual([...FLAVOR_IDS], ['gpt', 'gemini', 'both']);
    assert.deepEqual(Object.keys(FLAVORS), ['gpt', 'gemini', 'both']);

    assert.equal(FLAVORS.gpt.id, 'gpt');
    assert.equal(FLAVORS.gpt.productName, 'AI Pet (GPT)');
    assert.equal(FLAVORS.gpt.appId, 'local.aipet.gpt');
    assert.equal(FLAVORS.gpt.executableName, 'ai-pet-gpt');
    assert.equal(FLAVORS.gpt.cacheDirName, 'ai-pet-gpt');
    assert.deepEqual([...FLAVORS.gpt.providers], ['codex']);
    assert.deepEqual([...FLAVORS.gpt.pets], ['codex']);
    assert.equal(FLAVORS.gpt.primaryPet, 'codex');
    assert.equal(FLAVORS.gpt.title, 'GPT 桌宠');
    assert.equal(FLAVORS.gpt.hasMultiplePets, false);

    assert.equal(FLAVORS.gemini.id, 'gemini');
    assert.equal(FLAVORS.gemini.productName, 'AI Pet (Gemini)');
    assert.equal(FLAVORS.gemini.appId, 'local.aipet.gemini');
    assert.equal(FLAVORS.gemini.executableName, 'ai-pet-gemini');
    assert.equal(FLAVORS.gemini.cacheDirName, 'ai-pet-gemini');
    assert.deepEqual([...FLAVORS.gemini.providers], ['antigravity']);
    assert.deepEqual([...FLAVORS.gemini.pets], ['antigravity']);
    assert.equal(FLAVORS.gemini.primaryPet, 'antigravity');
    assert.equal(FLAVORS.gemini.title, 'Gemini 桌宠');
    assert.equal(FLAVORS.gemini.hasMultiplePets, false);

    assert.equal(FLAVORS.both.id, 'both');
    assert.equal(FLAVORS.both.productName, 'AI Pet');
    assert.equal(FLAVORS.both.appId, 'local.aipet.both');
    assert.equal(FLAVORS.both.executableName, 'ai-pet');
    assert.equal(FLAVORS.both.cacheDirName, 'ai-pet');
    assert.deepEqual([...FLAVORS.both.providers], ['codex', 'antigravity']);
    assert.deepEqual([...FLAVORS.both.pets], ['codex', 'antigravity']);
    assert.equal(FLAVORS.both.primaryPet, 'codex');
    assert.equal(FLAVORS.both.title, 'AI 桌宠');
    assert.equal(FLAVORS.both.hasMultiplePets, true);

    // Distinct appId, productName, executableName, cacheDirName across all 3 flavors
    for (const field of ['appId', 'productName', 'executableName', 'cacheDirName']) {
        const unique = new Set(FLAVOR_IDS.map(id => FLAVORS[id][field]));
        assert.equal(unique.size, 3, `Expected distinct ${field} per flavor`);
    }
});

test('resolveFlavor handles defaults, case-insensitivity, objects, and rejects unknown values', () => {
    assert.equal(resolveFlavor(null), FLAVORS.both);
    assert.equal(resolveFlavor(undefined), FLAVORS.both);
    assert.equal(resolveFlavor(''), FLAVORS.both);
    assert.equal(resolveFlavor('   '), FLAVORS.both);

    assert.equal(resolveFlavor('gpt'), FLAVORS.gpt);
    assert.equal(resolveFlavor('  GPT '), FLAVORS.gpt);
    assert.equal(resolveFlavor('Gemini'), FLAVORS.gemini);
    assert.equal(resolveFlavor('BOTH'), FLAVORS.both);
    assert.equal(resolveFlavor({ id: 'gpt' }), FLAVORS.gpt);
    assert.equal(resolveFlavor(FLAVORS.gemini), FLAVORS.gemini);

    assert.throws(() => resolveFlavor('claude'), /Unknown flavor/);
    assert.throws(() => resolveFlavor('dragon'), /Unknown flavor/);
    assert.throws(() => resolveFlavor(123), /Invalid flavor/);
    assert.throws(() => resolveFlavor({ id: 'invalid' }), /Invalid flavor/);
});

test('packaging builder config enforces asset and output separation across all 3 flavors', () => {
    const gptCfg = createBuilderConfig('gpt');
    const geminiCfg = createBuilderConfig('gemini');
    const bothCfg = createBuilderConfig('both');

    assert.equal(gptCfg.appId, 'local.aipet.gpt');
    assert.equal(gptCfg.productName, 'AI Pet (GPT)');
    assert.equal(gptCfg.win.executableName, 'ai-pet-gpt');
    assert.equal(gptCfg.directories.output, 'dist/gpt');
    assert.equal(gptCfg.win.icon, 'assets/icons/app-gpt.ico');
    assert.ok(gptCfg.files.includes('assets/codex/**/*'));
    assert.ok(gptCfg.files.includes('!assets/antigravity/**/*'));
    assert.ok(gptCfg.files.includes('assets/icons/tray-gpt.png'));
    assert.ok(!gptCfg.files.includes('assets/icons/tray-gemini.png'));

    assert.equal(geminiCfg.appId, 'local.aipet.gemini');
    assert.equal(geminiCfg.productName, 'AI Pet (Gemini)');
    assert.equal(geminiCfg.win.executableName, 'ai-pet-gemini');
    assert.equal(geminiCfg.directories.output, 'dist/gemini');
    assert.equal(geminiCfg.win.icon, 'assets/icons/app-gemini.ico');
    assert.ok(geminiCfg.files.includes('assets/antigravity/**/*'));
    assert.ok(geminiCfg.files.includes('!assets/codex/**/*'));
    assert.ok(geminiCfg.files.includes('assets/icons/tray-gemini.png'));
    assert.ok(!geminiCfg.files.includes('assets/icons/tray-gpt.png'));

    assert.equal(bothCfg.appId, 'local.aipet.both');
    assert.equal(bothCfg.productName, 'AI Pet');
    assert.equal(bothCfg.win.executableName, 'ai-pet');
    assert.equal(bothCfg.directories.output, 'dist/both');
    assert.equal(bothCfg.win.icon, 'assets/icons/app-both.ico');
    assert.ok(bothCfg.files.includes('assets/codex/**/*'));
    assert.ok(bothCfg.files.includes('assets/antigravity/**/*'));
    assert.ok(!bothCfg.files.includes('!assets/codex/**/*'));
    assert.ok(!bothCfg.files.includes('!assets/antigravity/**/*'));
});

test('runtime flavor resolution precedence and preview presets adapt to flavor', () => {
    const resolvedArg = resolveRuntimeFlavor({
        argv: ['electron', '.', '--flavor=gpt'],
        env: { AI_PET_FLAVOR: 'gemini' },
        appRoot: '/nonexistent',
        resolveFlavor,
    });
    assert.equal(resolvedArg, FLAVORS.gpt);

    const resolvedEnv = resolveRuntimeFlavor({
        argv: ['electron', '.'],
        env: { AI_PET_FLAVOR: 'gemini' },
        appRoot: '/nonexistent',
        resolveFlavor,
    });
    assert.equal(resolvedEnv, FLAVORS.gemini);

    const gptPresets = getPreviewPresets(FLAVORS.gpt).map(p => p.preset);
    const geminiPresets = getPreviewPresets(FLAVORS.gemini).map(p => p.preset);
    const bothPresets = getPreviewPresets(FLAVORS.both).map(p => p.preset);

    assert.deepEqual(gptPresets, ['live', 'idle', 'low', 'depleted', 'error', 'test-reset']);
    assert.deepEqual(geminiPresets, ['live', 'idle', 'low', 'depleted', 'error', 'test-reset']);
    assert.ok(bothPresets.includes('dragon-idle-cat-low'));
    assert.ok(bothPresets.includes('dragon-sleep-cat-idle'));
    assert.ok(bothPresets.includes('dragon-idle-cat-sleep'));
    assert.ok(bothPresets.includes('test-reset'));
});
