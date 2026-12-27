import fs from 'node:fs/promises';
import path from 'node:path';

const MAX_SAVED_CAPTURES = 20;
const CAPTURE_FILE_RE = /^capture-(\d+)(?:-\d+)?\.png$/;

function clampMaxWidth(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0)
        return 1024;
    return Math.min(3840, Math.max(160, Math.round(num)));
}

async function pruneOldCaptures(capturesDir, keepCount = MAX_SAVED_CAPTURES) {
    try {
        const entries = await fs.readdir(capturesDir, { withFileTypes: true });
        const captureFiles = entries
            .filter(entry => entry.isFile() && CAPTURE_FILE_RE.test(entry.name))
            .map(entry => {
                const match = CAPTURE_FILE_RE.exec(entry.name);
                return {
                    name: entry.name,
                    ts: match ? Number(match[1]) : 0,
                };
            })
            .sort((a, b) => (b.ts - a.ts) || b.name.localeCompare(a.name));

        if (captureFiles.length <= keepCount)
            return;

        const stale = captureFiles.slice(keepCount);
        await Promise.all(
            stale.map(item => fs.unlink(path.join(capturesDir, item.name)).catch(() => {})),
        );
    } catch {
        // Pruning is best-effort; never fail a completed capture
    }
}

/**
 * Capture the primary desktop display using Electron's desktopCapturer.
 * Persists PNG output to `<dataDir>/captures/capture-<timestamp>.png` (retaining the last 20 captures)
 * and optionally copies the captured nativeImage to the system clipboard.
 */
export async function capturePrimaryScreen({
    desktopCapturer,
    dataDir,
    copyImageToClipboard,
    maxWidth = 1024,
} = {}) {
    if (!desktopCapturer || typeof desktopCapturer.getSources !== 'function') {
        return {
            ok: false,
            error: 'DESKTOP_CAPTURER_UNAVAILABLE',
        };
    }

    const safeMaxWidth = clampMaxWidth(maxWidth);
    const thumbnailSize = {
        width: safeMaxWidth,
        height: Math.round(safeMaxWidth * 0.625),
    };

    try {
        const sources = await desktopCapturer.getSources({
            types: ['screen'],
            thumbnailSize,
        });

        if (!Array.isArray(sources) || sources.length === 0) {
            return {
                ok: false,
                error: 'NO_SCREEN_SOURCE',
            };
        }

        const primarySource = sources[0];
        const thumbnail = primarySource?.thumbnail;
        if (!thumbnail || typeof thumbnail.toPNG !== 'function') {
            return {
                ok: false,
                error: 'INVALID_THUMBNAIL',
            };
        }

        if (typeof thumbnail.isEmpty === 'function' && thumbnail.isEmpty()) {
            return {
                ok: false,
                error: 'EMPTY_CAPTURE',
            };
        }

        const pngBuffer = thumbnail.toPNG();
        if (!pngBuffer || pngBuffer.length === 0) {
            return {
                ok: false,
                error: 'EMPTY_PNG_BUFFER',
            };
        }

        const size = typeof thumbnail.getSize === 'function' ? thumbnail.getSize() : null;
        const width = Number.isFinite(Number(size?.width)) && Number(size.width) > 0
            ? Math.round(Number(size.width))
            : thumbnailSize.width;
        const height = Number.isFinite(Number(size?.height)) && Number(size.height) > 0
            ? Math.round(Number(size.height))
            : thumbnailSize.height;

        const dataUrl = typeof thumbnail.toDataURL === 'function'
            ? thumbnail.toDataURL()
            : `data:image/png;base64,${Buffer.from(pngBuffer).toString('base64')}`;

        const ts = Date.now();
        let filePath = null;

        if (typeof dataDir === 'string' && dataDir.trim()) {
            const capturesDir = path.join(dataDir, 'captures');
            await fs.mkdir(capturesDir, { recursive: true });
            filePath = path.join(capturesDir, `capture-${ts}.png`);
            await fs.writeFile(filePath, pngBuffer);
            await pruneOldCaptures(capturesDir, MAX_SAVED_CAPTURES);
        }

        if (typeof copyImageToClipboard === 'function') {
            try {
                await copyImageToClipboard(thumbnail);
            } catch {
                // Best-effort clipboard copy; capture still succeeded
            }
        }

        return {
            ok: true,
            filePath,
            dataUrl,
            width,
            height,
            ts,
        };
    } catch (error) {
        return {
            ok: false,
            error: error?.message || 'CAPTURE_FAILED',
        };
    }
}
