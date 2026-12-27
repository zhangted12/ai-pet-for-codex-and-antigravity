import crypto from 'node:crypto';
import path from 'node:path';
import { readJsonSafe, writeJsonAtomic } from '../collector/storage.js';

const MAX_NOTE_LENGTH = 50_000;
const MAX_TODO_LENGTH = 500;
const MAX_TODOS = 300;

function normalizeTodo(raw, fallbackTs) {
    if (!raw || typeof raw !== 'object')
        return null;
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, MAX_TODO_LENGTH) : '';
    if (!id || !text)
        return null;
    const done = Boolean(raw.done);
    const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : fallbackTs;
    const doneAt = done && Number.isFinite(Number(raw.doneAt)) ? Number(raw.doneAt) : null;

    return {
        id,
        text,
        done,
        createdAt,
        doneAt,
    };
}

export class NotesStore {
    constructor(dataDir, options = {}) {
        this.dataDir = dataDir;
        this.filePath = path.join(dataDir, 'notes.json');
        this._now = typeof options.now === 'function' ? options.now : () => Date.now();
        this._state = {
            schemaVersion: 1,
            note: '',
            todos: [],
            updatedAt: new Date(this._now()).toISOString(),
        };
    }

    async load() {
        const now = this._now();
        let raw = null;
        try {
            raw = await readJsonSafe(this.filePath);
        } catch {
            raw = null;
        }

        if (raw && typeof raw === 'object') {
            const note = typeof raw.note === 'string' ? raw.note.slice(0, MAX_NOTE_LENGTH) : '';
            const todos = Array.isArray(raw.todos)
                ? raw.todos.map(item => normalizeTodo(item, now)).filter(Boolean).slice(0, MAX_TODOS)
                : [];
            this._state = {
                schemaVersion: 1,
                note,
                todos,
                updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(now).toISOString(),
            };
        } else {
            this._state = {
                schemaVersion: 1,
                note: '',
                todos: [],
                updatedAt: new Date(now).toISOString(),
            };
        }

        return this.getState();
    }

    getState() {
        return {
            note: this._state.note,
            todos: this._state.todos.map(item => ({ ...item })),
            updatedAt: this._state.updatedAt,
        };
    }

    async setNote(text) {
        const safeText = typeof text === 'string' ? text.slice(0, MAX_NOTE_LENGTH) : '';
        this._state.note = safeText;
        await this._save();
        return this.getState();
    }

    async addTodo(text) {
        const trimmed = typeof text === 'string' ? text.trim().slice(0, MAX_TODO_LENGTH) : '';
        if (!trimmed) {
            return {
                ok: false,
                error: 'EMPTY_TODO',
                todo: null,
                state: this.getState(),
            };
        }

        const now = this._now();
        const todo = {
            id: `todo-${crypto.randomBytes(6).toString('hex')}`,
            text: trimmed,
            done: false,
            createdAt: now,
            doneAt: null,
        };

        this._state.todos.push(todo);
        if (this._state.todos.length > MAX_TODOS) {
            this._state.todos = this._state.todos.slice(-MAX_TODOS);
        }
        await this._save(now);

        return {
            ok: true,
            todo: { ...todo },
            state: this.getState(),
        };
    }

    async toggleTodo(id) {
        const todo = this._state.todos.find(item => item.id === id);
        if (!todo) {
            return {
                ok: false,
                error: 'NOT_FOUND',
                todo: null,
                justCompleted: false,
                state: this.getState(),
            };
        }

        const now = this._now();
        const wasDone = todo.done;
        todo.done = !wasDone;
        todo.doneAt = todo.done ? now : null;
        const justCompleted = !wasDone && todo.done;

        await this._save(now);

        return {
            ok: true,
            todo: { ...todo },
            justCompleted,
            state: this.getState(),
        };
    }

    async deleteTodo(id) {
        const before = this._state.todos.length;
        this._state.todos = this._state.todos.filter(item => item.id !== id);
        const removed = this._state.todos.length !== before;
        if (removed) {
            await this._save();
        }
        return {
            ok: true,
            removed,
            state: this.getState(),
        };
    }

    async clearCompleted() {
        const before = this._state.todos.length;
        this._state.todos = this._state.todos.filter(item => !item.done);
        const removedCount = before - this._state.todos.length;
        if (removedCount > 0) {
            await this._save();
        }
        return {
            ok: true,
            removedCount,
            state: this.getState(),
        };
    }

    async _save(now = this._now()) {
        this._state.updatedAt = new Date(now).toISOString();
        await writeJsonAtomic(this.filePath, this._state);
    }
}
