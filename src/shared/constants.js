/**
 * Shared application constants and provider metadata.
 * Pure ESM module with zero runtime dependencies (safe in Node.js and Electron renderer).
 */

export const PET_SIZE_MIN = 64;
export const PET_SIZE_MAX = 192;
export const PET_SIZE_STEP = 8;
export const DEFAULT_PET_SIZE = 104;

export const PET_SIZES = Object.freeze(
    Array.from(
        { length: Math.floor((PET_SIZE_MAX - PET_SIZE_MIN) / PET_SIZE_STEP) + 1 },
        (_v, index) => PET_SIZE_MIN + index * PET_SIZE_STEP,
    ),
);

export const DEFAULT_LOW_QUOTA_THRESHOLD = 25;
export const DEFAULT_POLL_INTERVAL_MS = 60_000;
export const DEFAULT_RESET_INTERVAL_MS = 300_000;
export const DEFAULT_HOOK_PORT = 17823;

export const ALL_PROVIDER_IDS = Object.freeze([
    'codex',
    'antigravity',
    'claude',
    'cursor',
    'copilot',
]);

export const PROVIDER_META = Object.freeze({
    codex: Object.freeze({
        id: 'codex',
        label: 'Codex',
        shortLabel: 'GPT',
        petName: '龙娘',
        petNameEn: 'Dragon',
        accent: '#c3b9f5',
        cliName: 'codex',
        envVar: 'CODEX_BIN',
        supportsResets: true,
        spriteMode: 'png-rig',
    }),
    antigravity: Object.freeze({
        id: 'antigravity',
        label: 'Antigravity',
        shortLabel: 'Gemini',
        petName: '猫娘',
        petNameEn: 'Cat',
        accent: '#f7a0ce',
        cliName: 'agy',
        envVar: 'AGY_BIN',
        supportsResets: true,
        spriteMode: 'png-rig',
    }),
    claude: Object.freeze({
        id: 'claude',
        label: 'Claude Code',
        shortLabel: 'Claude',
        petName: '狐娘',
        petNameEn: 'Fox',
        accent: '#f6ad7b',
        cliName: 'claude',
        envVar: 'CLAUDE_BIN',
        supportsResets: false,
        spriteMode: 'svg-companion',
    }),
    cursor: Object.freeze({
        id: 'cursor',
        label: 'Cursor',
        shortLabel: 'Cursor',
        petName: '鸮灵',
        petNameEn: 'Owl',
        accent: '#7bdff2',
        cliName: 'cursor',
        envVar: 'CURSOR_BIN',
        supportsResets: false,
        spriteMode: 'svg-companion',
    }),
    copilot: Object.freeze({
        id: 'copilot',
        label: 'GitHub Copilot',
        shortLabel: 'Copilot',
        petName: '柴犬',
        petNameEn: 'Shiba',
        accent: '#98f5a1',
        cliName: 'gh',
        envVar: 'COPILOT_BIN',
        supportsResets: false,
        spriteMode: 'svg-companion',
    }),
});
