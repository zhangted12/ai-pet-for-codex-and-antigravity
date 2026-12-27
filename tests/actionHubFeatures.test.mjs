import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { ChatService } from '../src/features/chatService.js';
import { DEFAULT_WEB_LAUNCHERS, isSafeLaunchUrl, LauncherService } from '../src/features/launcherService.js';
import { NotesStore } from '../src/features/notesStore.js';
import { FOOD_CATALOG, JOB_CATALOG, RpgStore } from '../src/features/rpgStore.js';
import { SystemToolkit } from '../src/features/systemToolkit.js';

test('RpgStore: pat, feed, job dispatch/claim, level-up and persistence', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-rpg-'));
    try {
        let nowMs = 1_750_000_000_000;
        const store = new RpgStore(tmp, { now: () => nowMs });
        await store.load();
        assert.equal(store.getState().coins, 100);
        assert.equal(FOOD_CATALOG.length, 6);
        assert.equal(JOB_CATALOG.length, 6);

        const patRes = await store.pat('codex');
        assert.equal(patRes.ok, true);
        assert.ok(patRes.pet.affection > 20);

        const feedRes = await store.feed('codex', 'matcha-cake');
        assert.equal(feedRes.ok, true);
        assert.equal(feedRes.state.coins, 87);

        const startJob = await store.startJob('codex', 'code-review');
        assert.equal(startJob.ok, true);
        assert.ok(startJob.pet.activeJob);

        nowMs += 65_000;
        const claimRes = await store.claimJob('codex');
        assert.equal(claimRes.ok, true);
        assert.equal(claimRes.pet.activeJob, null);
        assert.ok(claimRes.state.coins > 85);

        const rewardRes = await store.rewardActivity('codex', {
            type: 'pomodoro',
            coins: 30,
            exp: 120,
            best2048: 512,
            bestWpm: 88,
        });
        assert.equal(rewardRes.ok, true);
        assert.equal(rewardRes.leveledUp, true);
        assert.ok(rewardRes.pet.level >= 2);
        assert.equal(rewardRes.state.best2048, 512);
        assert.equal(rewardRes.state.bestWpm, 88);

        const reloaded = new RpgStore(tmp, { now: () => nowMs });
        await reloaded.load();
        assert.equal(reloaded.getState().best2048, 512);
        assert.ok(reloaded.getState().pets.codex.level >= 2);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('LauncherService: curated web portals, desktop detection, custom CRUD, and URL security', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-launch-'));
    try {
        assert.ok(DEFAULT_WEB_LAUNCHERS.length >= 9);
        assert.equal(isSafeLaunchUrl('https://chatgpt.com'), true);
        assert.equal(isSafeLaunchUrl('javascript:alert(1)'), false);
        assert.equal(isSafeLaunchUrl('http://example.com'), false);

        const openedUrls = [];
        const service = new LauncherService(tmp, {
            openExternal: async (url) => { openedUrls.push(url); },
            openPath: async () => '',
        });
        await service.load();

        const catalog = service.getCatalog();
        assert.ok(catalog.web.length >= 9);
        assert.ok(Array.isArray(catalog.desktop) && catalog.desktop.length > 0);

        const added = await service.addCustom({
            name: 'Docs',
            icon: '📘',
            kind: 'web',
            target: 'https://antigravity.google/docs',
        });
        assert.equal(added.ok, true);
        const launchRes = await service.launch(added.item.id);
        assert.equal(launchRes.ok, true);
        assert.deepEqual(openedUrls, ['https://antigravity.google/docs']);

        const bad = await service.addCustom({
            name: 'Bad',
            kind: 'web',
            target: 'javascript:evil()',
        });
        assert.equal(bad.ok, false);

        const removed = await service.removeCustom(added.item.id);
        assert.equal(removed.ok, true);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('ChatService: local persona intent replies + OpenAI-compatible API call & error fallback', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-chat-'));
    try {
        const chat = new ChatService(tmp);
        await chat.load();

        const quotaReply = await chat.sendMessage({
            petId: 'codex',
            text: '汇报一下当前额度',
            quotaProviders: [{
                id: 'codex',
                label: 'Codex',
                status: 'ok',
                windows: [{ id: 'primary', label: 'Primary', windowDurationMins: 300, remainingPercent: 82, resetsAt: null }],
            }],
            locale: 'zh-CN',
        });
        assert.equal(quotaReply.ok, true);
        assert.match(quotaReply.reply.content, /82%/);

        await chat.updateConfig({
            mode: 'openai-compatible',
            baseUrl: 'http://localhost:11434/v1',
            model: 'qwen2.5:7b',
        });

        const apiReply = await chat.sendMessage({
            petId: 'antigravity',
            text: 'hello',
            locale: 'en-US',
            fetchImpl: async () => ({
                ok: true,
                status: 200,
                json: async () => ({
                    choices: [{ message: { content: 'Meow from local LLM!' } }],
                }),
            }),
        });
        assert.equal(apiReply.ok, true);
        assert.equal(apiReply.reply.content, 'Meow from local LLM!');

        const fallbackReply = await chat.sendMessage({
            petId: 'antigravity',
            text: 'hello again',
            locale: 'en-US',
            fetchImpl: async () => { throw new Error('ECONNREFUSED'); },
        });
        assert.equal(fallbackReply.ok, true);
        assert.ok(fallbackReply.reply.content.length > 0);
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});

test('NotesStore & SystemToolkit: todo rewards, sticky note persistence, CPU/RAM stats & clipboard ring buffer', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-pet-notes-'));
    try {
        const notes = new NotesStore(tmp);
        await notes.load();
        await notes.setNote('Remember to ship v2');
        const added = await notes.addTodo('Finish radial hub');
        const todos = added.todos ?? added.state?.todos;
        assert.equal(todos.length, 1);

        const toggled = await notes.toggleTodo(todos[0].id);
        assert.equal(toggled.justCompleted, true);
        assert.equal(toggled.todo.done, true);

        const toolkit = new SystemToolkit();
        const stats = toolkit.getSystemStats();
        assert.ok(stats.memTotalGb > 0);
        assert.ok(stats.memPercent >= 0 && stats.memPercent <= 100);

        toolkit.recordClipboard('alpha');
        toolkit.recordClipboard('beta');
        toolkit.recordClipboard('alpha');
        const hist = toolkit.getClipboardHistory();
        assert.equal(hist.length, 2);
        assert.equal(hist[0].text, 'alpha');
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
