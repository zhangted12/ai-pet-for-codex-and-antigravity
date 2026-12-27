export const DEFAULT_REPO = 'zhangted12/ai-pet-for-codex-and-antigravity';
export const DEFAULT_TIMEOUT_MS = 8000;

export function parseSemver(input) {
    if (typeof input !== 'string') {
        return null;
    }
    const trimmed = input.trim().replace(/^[vV]/, '');
    if (!trimmed) {
        return null;
    }
    const withoutBuild = trimmed.split('+')[0];
    const dashIndex = withoutBuild.indexOf('-');
    const corePart = dashIndex === -1 ? withoutBuild : withoutBuild.slice(0, dashIndex);
    const prePart = dashIndex === -1 ? '' : withoutBuild.slice(dashIndex + 1);

    const coreSegments = corePart.split('.');
    if (coreSegments.length === 0 || coreSegments.length > 3) {
        return null;
    }
    const numbers = [];
    for (const seg of coreSegments) {
        if (!/^\d+$/.test(seg)) {
            return null;
        }
        numbers.push(Number.parseInt(seg, 10));
    }
    while (numbers.length < 3) {
        numbers.push(0);
    }

    const prerelease = prePart
        ? prePart.split('.').map((id) => (/^\d+$/.test(id) ? Number.parseInt(id, 10) : id))
        : [];

    return {
        major: numbers[0],
        minor: numbers[1],
        patch: numbers[2],
        prerelease,
        normalized: `${numbers[0]}.${numbers[1]}.${numbers[2]}${prePart ? `-${prePart}` : ''}`,
    };
}

export function compareSemver(a, b) {
    const pa = parseSemver(String(a ?? ''));
    const pb = parseSemver(String(b ?? ''));
    if (!pa && !pb) return 0;
    if (!pa) return -1;
    if (!pb) return 1;

    for (const key of ['major', 'minor', 'patch']) {
        if (pa[key] !== pb[key]) {
            return pa[key] > pb[key] ? 1 : -1;
        }
    }

    const preA = pa.prerelease;
    const preB = pb.prerelease;
    if (preA.length === 0 && preB.length === 0) return 0;
    if (preA.length === 0) return 1;
    if (preB.length === 0) return -1;

    const len = Math.max(preA.length, preB.length);
    for (let i = 0; i < len; i += 1) {
        if (i >= preA.length) return -1;
        if (i >= preB.length) return 1;
        const idA = preA[i];
        const idB = preB[i];
        if (idA === idB) continue;
        const numA = typeof idA === 'number';
        const numB = typeof idB === 'number';
        if (numA && numB) return idA > idB ? 1 : -1;
        if (numA) return -1;
        if (numB) return 1;
        return idA > idB ? 1 : -1;
    }
    return 0;
}

function normalizeTagVersion(raw) {
    if (typeof raw !== 'string') {
        return null;
    }
    const parsed = parseSemver(raw);
    if (parsed) {
        return parsed.normalized;
    }
    const stripped = raw.trim().replace(/^[vV]/, '');
    return stripped || null;
}

function normalizeAssets(rawAssets) {
    if (!Array.isArray(rawAssets)) {
        return [];
    }
    return rawAssets
        .filter((asset) => asset && typeof asset.name === 'string')
        .map((asset) => ({
            name: asset.name,
            size: Number.isFinite(asset.size) ? asset.size : 0,
            downloadUrl: typeof asset.browser_download_url === 'string' ? asset.browser_download_url : null,
            contentType: typeof asset.content_type === 'string' ? asset.content_type : null,
        }));
}

export async function checkForUpdates({
    currentVersion,
    repo = DEFAULT_REPO,
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
    const cleanCurrent = normalizeTagVersion(currentVersion) ?? String(currentVersion ?? '').trim();
    const baseResult = {
        ok: false,
        updateAvailable: false,
        currentVersion: cleanCurrent,
        latestVersion: null,
        releaseUrl: null,
        publishedAt: null,
        notes: null,
        assets: [],
    };

    if (typeof fetchImpl !== 'function') {
        return { ...baseResult, error: 'Fetch API is not available' };
    }
    if (typeof repo !== 'string' || !/^[^/\s]+\/[^/\s]+$/.test(repo.trim())) {
        return { ...baseResult, error: 'Invalid GitHub repository slug' };
    }

    const url = `https://api.github.com/repos/${repo.trim()}/releases/latest`;
    const controller = new AbortController();
    const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;
    const timer = setTimeout(() => controller.abort(), effectiveTimeout);
    if (typeof timer?.unref === 'function') {
        timer.unref();
    }

    try {
        const response = await fetchImpl(url, {
            method: 'GET',
            headers: {
                Accept: 'application/vnd.github+json',
                'User-Agent': `ai-pet-windows/${cleanCurrent || '0.0.0'}`,
            },
            signal: controller.signal,
        });

        if (!response || !response.ok) {
            const status = response?.status ?? 'unknown';
            return {
                ...baseResult,
                error: `GitHub API returned HTTP ${status}`,
            };
        }

        const data = await response.json();
        if (!data || typeof data !== 'object') {
            return { ...baseResult, error: 'Unexpected release payload' };
        }

        const latestVersion = normalizeTagVersion(data.tag_name ?? data.name);
        if (!latestVersion) {
            return { ...baseResult, error: 'Release tag_name is missing' };
        }

        const updateAvailable = Boolean(
            cleanCurrent && compareSemver(latestVersion, cleanCurrent) > 0,
        );

        return {
            ok: true,
            updateAvailable,
            currentVersion: cleanCurrent,
            latestVersion,
            releaseUrl: typeof data.html_url === 'string' ? data.html_url : null,
            publishedAt: typeof data.published_at === 'string' ? data.published_at : null,
            notes: typeof data.body === 'string' ? data.body : '',
            assets: normalizeAssets(data.assets),
        };
    } catch (error) {
        const isAbort = error?.name === 'AbortError';
        return {
            ...baseResult,
            error: isAbort
                ? `Update check timed out after ${effectiveTimeout}ms`
                : (error?.message || String(error)),
        };
    } finally {
        clearTimeout(timer);
    }
}

export default { compareSemver, parseSemver, checkForUpdates };
