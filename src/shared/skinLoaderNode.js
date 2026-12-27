/**
 * Node.js-only filesystem skin loader.
 * Reads built-in manifests from `<appRoot>/skins/<id>/manifest.json` and user custom skins
 * from `<dataDir>/skins/<id>/manifest.json`, validates them, and returns the combined catalog.
 */

import fs from 'node:fs';
import path from 'node:path';

import { BUILTIN_SKINS, validateSkinManifest } from './skinCatalog.js';
import { buildSkinCatalog } from './skinLoader.js';

function scanSkinsDirectory(skinsDir, { builtin = false } = {}) {
    const loaded = [];
    const warnings = [];

    if (!skinsDir || typeof skinsDir !== 'string') {
        return { loaded, warnings };
    }

    let entries;
    try {
        entries = fs.readdirSync(skinsDir, { withFileTypes: true });
    } catch {
        return { loaded, warnings };
    }

    for (const entry of entries) {
        if (!entry.isDirectory()) {
            continue;
        }
        const manifestPath = path.join(skinsDir, entry.name, 'manifest.json');
        if (!fs.existsSync(manifestPath)) {
            continue;
        }
        try {
            const rawText = fs.readFileSync(manifestPath, 'utf8');
            const parsed = JSON.parse(rawText);
            const validation = validateSkinManifest({ ...parsed, builtin });
            if (!validation.valid || !validation.normalized) {
                warnings.push({
                    path: manifestPath,
                    errors: validation.errors,
                });
                continue;
            }
            loaded.push({
                ...validation.normalized,
                sourceDir: path.join(skinsDir, entry.name),
            });
        } catch (err) {
            warnings.push({
                path: manifestPath,
                errors: [err instanceof Error ? err.message : String(err)],
            });
        }
    }

    return { loaded, warnings };
}

/**
 * Load all valid skins from repo `skins/` and optional user `<dataDir>/skins/`.
 * Always falls back to / includes `BUILTIN_SKINS` so the catalog is never empty.
 */
export function loadSkinsFromDisk({ appRoot = null, dataDir = null } = {}) {
    const repoSkinsDir = appRoot ? path.join(appRoot, 'skins') : null;
    const userSkinsDir = dataDir ? path.join(dataDir, 'skins') : null;

    const repoScan = scanSkinsDirectory(repoSkinsDir, { builtin: true });
    const userScan = scanSkinsDirectory(userSkinsDir, { builtin: false });

    const catalog = buildSkinCatalog(
        [...repoScan.loaded, ...userScan.loaded],
        BUILTIN_SKINS,
    );

    return {
        skins: catalog,
        warnings: [...repoScan.warnings, ...userScan.warnings],
        userSkinsDir,
    };
}

/**
 * Ensure the user custom skins directory `<dataDir>/skins` exists and return its path.
 */
export function ensureUserSkinsDir(dataDir) {
    const dir = path.join(dataDir, 'skins');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}
