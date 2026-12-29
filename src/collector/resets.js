/**
 * Public reset announcements, deliberately separate from account quotas.
 * Faithful Node.js ESM port of collector/resets.py.
 */

export const DAY = 86400;
export const WEEK = 7 * DAY;

export const CODEX_URL = 'https://codexreset.today/reset-events.json';
export const NEXT_URL = 'https://nextreset.org/api/v1/status.json';
export const HISTORY_URL = 'https://geminireset.app/api/v1/resets.json';
export const LATEST_URL = 'https://geminireset.app/api/v1/latest';
export const RANK_URL = 'https://opentherank.com/antigravity-reset/';

export const ARCHIVES = Object.freeze({
    codex: 'https://nextreset.org/api/v1/events.json',
    antigravity: 'https://nextreset.org/api/v1/antigravity/events.json',
});

export const AG_AUTHORS = new Set(['_mohansolo', '_anshulr', 'kevinhou22', 'antigravity']);

export const EMPTY = Object.freeze({
    events: Object.freeze([]),
    seen: Object.freeze([]),
    initialized: false,
});

const USER_AGENT = 'AI-Pet/1.0 quota tracker';
const FETCH_TIMEOUT_MS = 10_000;
const POST_URL_RE = /^https:\/\/(?:x|twitter)\.com\/(\w+)\/status\/(\d+)$/;
const NEXTRESET_NOTE_RE = /^https:\/\/nextreset\.org\/codex-reset-\d{8}\.txt$/;
const TZ_SUFFIX_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const GEMINI_DONE_RE = /\b(?:we have|we’ve|we've|we just) (?:also )?(?:already )?reset\b|\brolled out quota resets\b/i;
const RANK_DATE_RE = /Latest recorded reset: \w+, (\w+) (\d+), (\d{4}), (\d+:\d+) UTC/;

function parseEpoch(stamp) {
    if (typeof stamp !== 'string' || !TZ_SUFFIX_RE.test(stamp.trim()))
        throw new Error('Missing reset timezone');
    const ms = Date.parse(stamp);
    if (!Number.isFinite(ms))
        throw new Error(`Invalid reset timestamp: ${stamp}`);
    return Math.trunc(ms / 1000);
}

function makeEvent(stamp, url, summary, confidence, scope, stage, { expected = null, until = null } = {}) {
    const match = typeof url === 'string' ? POST_URL_RE.exec(url) : null;
    if (!match || typeof summary !== 'string')
        throw new Error('Invalid reset post or summary');

    const published = parseEpoch(stamp);
    const at = stage === 'planned' ? parseEpoch(expected) : published;
    return {
        id: match[2],
        posts: [match[2]],
        published_at: published,
        at,
        stage,
        expires: until ? Math.min(parseEpoch(until), at + DAY) : at + DAY,
        url,
        author: `@${match[1]}`,
        summary,
        confidence,
        scope,
    };
}

export function parseCodex(data) {
    if (!data || !Array.isArray(data.events))
        throw new Error('Missing codex events array');

    const rows = [];
    for (const e of data.events) {
        if (!e || e.credit_kind !== 'cycle' || !e.published_at || !e.source_url)
            continue;
        const verified = e.confirmation_track === 'official' && e.confidence === 'high';
        let expected = null;
        let stage;
        if (e.type === 'upcoming-reset-announced') {
            expected = e.announced_deadline_utc;
            stage = verified && expected ? 'planned' : 'pending';
        } else if (e.type === 'public-social-confirmed' && verified) {
            stage = 'confirmed';
        } else {
            continue;
        }
        rows.push(makeEvent(e.published_at, e.source_url, e.summary, e.confidence, 'cycle', stage, { expected }));
    }
    return rows;
}

export function parseNextReset(data) {
    if (!data || typeof data !== 'object' || !Object.hasOwn(data, 'latestConfirmedGlobal'))
        throw new Error('Missing latestConfirmedGlobal');

    const e = data.latestConfirmedGlobal;
    if (!e || e.lifecycle !== 'confirmed' || e.resetType !== 'automatic_global')
        return [];
    const stage = e.verificationStatus === 'primary_verified' ? 'confirmed' : 'pending';
    return [makeEvent(e.confirmedAt, e.sourceUrl, e.summary.zh, e.verificationStatus, 'cycle', stage)];
}

export function parseGemini(events) {
    if (!Array.isArray(events))
        throw new Error('Expected gemini events array');

    const rows = [];
    for (const e of events) {
        if (!e || e.scope !== 'antigravity' || e.kind !== 'quota_reset')
            continue;
        if (typeof e.quote !== 'string' || typeof e.author !== 'string')
            throw new Error('Invalid gemini reset entry');
        // announcedAt alone never proves completion. Require explicit past-tense evidence.
        const done = GEMINI_DONE_RE.test(e.quote);
        const verified = AG_AUTHORS.has(e.author.replace(/^@+/, ''));
        // GeminiReset omits planScope when the announcement names no plan.
        const scope = Object.hasOwn(e, 'planScope') ? e.planScope : 'unknown';
        rows.push(makeEvent(
            e.announcedAt,
            e.source,
            e.title.zh,
            'tracker',
            scope,
            verified && done ? 'confirmed' : 'pending',
        ));
    }
    return rows;
}

export function parseArchive(product, data) {
    if (!data || !Array.isArray(data.events))
        throw new Error(`Missing ${product} archive events`);

    const rows = [];
    for (const e of data.events) {
        let verified;
        let url;
        let summary;
        let scope;

        if (product === 'codex') {
            if (e.resetType !== 'automatic_global')
                continue;
            verified = e.verificationStatus === 'primary_verified';
            url = e.sourceUrl;
            // NextReset sometimes cites its own confirmation note. Link the original announcement.
            if (typeof url === 'string' && NEXTRESET_NOTE_RE.test(url) && Array.isArray(e.evidence)) {
                const announcement = e.evidence.find(item => item?.role === 'announcement');
                if (announcement?.sourceUrl)
                    url = announcement.sourceUrl;
            }
            summary = e.summary.zh;
            scope = 'cycle';
        } else {
            if (e.eventType !== 'extra_public_reset' || !e.modelScope?.gemini)
                continue;
            if (!Array.isArray(e.evidence) || e.evidence.length === 0)
                throw new Error('Missing antigravity archive evidence');
            const proof = e.evidence[e.evidence.length - 1];
            verified = AG_AUTHORS.has(proof.author);
            url = proof.sourceUrl;
            summary = proof.text;
            scope = e.affectedUsers;
        }

        const life = e.lifecycle;
        let expected = e.expectedAt ?? null; // Omitted for unscheduled events.
        let stamp;
        let stage;
        if (life === 'confirmed' && verified && e.confirmedAt) {
            stamp = e.confirmedAt;
            stage = 'confirmed';
            expected = null;
        } else {
            stamp = e.announcementAt || e.evidence[0].publishedAt;
            const scheduled = Boolean(
                verified && expected && (life === 'announced' || life === 'scheduled' || life === 'planned'),
            );
            stage = scheduled ? 'planned' : 'pending';
        }

        const row = makeEvent(
            stamp,
            url,
            summary,
            verified ? 'primary_verified' : 'tracker',
            scope,
            stage,
            { expected },
        );
        if (life === 'rolling_out')
            row.rollingOut = true;
        row.id = e.eventId;
        row.posts = e.evidence.map(p => String(p.sourceUrl).split('/').pop());
        rows.push(row);
    }

    if (product === 'codex') {
        if (!Array.isArray(data.possibleSignals))
            throw new Error('Missing codex possibleSignals');
        for (const signal of data.possibleSignals) {
            if (signal.resetType === 'automatic_global') {
                rows.push(makeEvent(
                    signal.lastSupportingEvidenceAt,
                    signal.evidence[0].sourceUrl,
                    signal.summary.zh,
                    'possible',
                    'cycle',
                    'pending',
                    { until: signal.expiresAt },
                ));
            }
        }
    }

    return rows;
}

export function parseRank(html) {
    if (typeof html !== 'string')
        throw new Error('Expected HTML string for rank source');

    const text = html.replace(/<[^>]*>/g, ' ').trim().replace(/\s+/g, ' ');
    const match = RANK_DATE_RE.exec(text);
    if (!match)
        throw new Error('Missing Antigravity reset date');

    const parsedMs = Date.parse(`${match[2]} ${match[1]} ${match[3]} ${match[4]}:00 +0000`);
    if (!Number.isFinite(parsedMs))
        throw new Error('Invalid Antigravity reset date');

    const stamp = Math.trunc(parsedMs / 1000);
    return [{
        id: `rank-${stamp}`,
        posts: [],
        published_at: stamp,
        at: stamp,
        expires: stamp + DAY,
        stage: 'pending',
        url: RANK_URL,
        author: null,
        summary: 'Antigravity 配额重置',
        confidence: 'tracker',
        scope: 'unknown',
    }];
}

export const SOURCES = Object.freeze({
    codex: Object.freeze([
        [CODEX_URL, parseCodex],
        [NEXT_URL, parseNextReset],
    ]),
    antigravity: Object.freeze([
        [HISTORY_URL, data => parseGemini(data.events)],
        [LATEST_URL, data => parseGemini([data.latest])],
        [RANK_URL, parseRank],
    ]),
});

export function phase(e, now) {
    if (e.published_at > now)
        return 'normal';
    if (e.stage === 'planned' && now < e.at)
        return e.at <= now + WEEK ? 'upcoming_7d' : 'normal';
    return 'pending';
}

export function updateProduct(previous, events, status, now) {
    const prev = previous && Array.isArray(previous.events)
        ? previous
        : { events: [], seen: [], initialized: false };

    // Link the announcement and confirmation posts to the same NextReset event.
    const rows = [...prev.events, ...events];
    const aliases = new Map();
    for (const e of rows) {
        const posts = Array.isArray(e.posts) ? e.posts : [];
        if (!posts.includes(e.id)) {
            for (const post of posts)
                aliases.set(post, e.id);
        }
    }

    const merged = new Map();
    for (let e of rows) {
        // A future publication cannot serve as proof, even if we subsequently go offline.
        if (e.published_at > now)
            e = { ...e, stage: 'pending' };

        const key = aliases.get(e.id) ?? e.id;
        const prior = merged.get(key);
        if (prior && prior.stage === 'confirmed' && e.stage !== 'confirmed')
            continue;
        if (prior && e.id !== key && (prior.stage === 'confirmed' || e.stage !== 'confirmed'))
            continue;
        if (prior && e.id !== key)
            e = { ...e, posts: prior.posts };

        merged.set(key, { ...e, id: key });
    }

    const minutes = new Set();
    for (const e of merged.values()) {
        if (e.url !== RANK_URL)
            minutes.add(Math.floor(e.at / 60));
    }

    const active = [];
    for (const e of merged.values()) {
        if (now < e.expires && (e.url !== RANK_URL || !minutes.has(Math.floor(e.at / 60))))
            active.push({ ...e, phase: phase(e, now) });
    }

    active.sort((a, b) => {
        const ka = a.stage === 'planned' ? a.at : -a.at;
        const kb = b.stage === 'planned' ? b.at : -b.at;
        return ka - kb;
    });

    const seen = new Set(prev.seen ?? []);
    const retained = new Set();
    const newEvents = [];

    for (const e of active) {
        // Only scheduled announcements can start an automatic interaction.
        if (e.phase === 'upcoming_7d') {
            const keys = [e.id, ...(e.posts ?? [])].map(i => `${i}:upcoming_7d`);
            const alreadySeen = keys.some(k => seen.has(k));
            if (prev.initialized && !alreadySeen)
                newEvents.push(e);
            for (const k of keys) {
                seen.add(k);
                retained.add(k);
            }
        }
    }

    const state = retained.size > 0 ? 'upcoming_7d' : 'normal';

    return {
        state,
        events: active,
        seen: [...retained].sort(),
        new_events: newEvents,
        initialized: Boolean(prev.initialized || (status?.sources?.length > 0)),
        source_status: status,
    };
}

async function defaultFetchSource(url, fetchImpl = globalThis.fetch, timeoutMs = FETCH_TIMEOUT_MS) {
    const response = await fetchImpl(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok)
        throw new Error(`HTTP ${response.status}`);
    const raw = await response.text();
    return url === RANK_URL ? raw : JSON.parse(raw);
}

async function collectProduct(product, options = {}) {
    const errors = [];
    const sources = [];
    const events = [];

    const fetchSource = options.fetchSource
        ?? (url => defaultFetchSource(url, options.fetch ?? globalThis.fetch, options.timeoutMs ?? FETCH_TIMEOUT_MS));

    const archiveUrl = ARCHIVES[product];
    const pipeline = [
        [archiveUrl, data => parseArchive(product, data)],
        ...(SOURCES[product] ?? []),
    ];

    // Read lifecycle evidence even when the ordinary tracker is healthy.
    for (const [url, parse] of pipeline) {
        let rows;
        try {
            const payload = await fetchSource(url);
            rows = parse(payload);
            if (!Array.isArray(rows) || rows.length === 0)
                throw new Error('Empty reset history');
        } catch (error) {
            errors.push(`${url}: ${error?.message ?? String(error)}`);
            continue;
        }
        sources.push(url);
        events.push(...rows);
        if (url !== archiveUrl)
            break;
    }

    return { events, status: { sources, errors } };
}

/**
 * Fetch and merge public reset events for ONLY the requested providerIds.
 * Returns an object keyed by each requested providerId.
 */
export async function collectResets(
    providerIds,
    previousProviders = {},
    nowSec = Math.floor(Date.now() / 1000),
    options = {},
) {
    const requested = Array.from(providerIds ?? []).filter(id => Object.hasOwn(SOURCES, id));
    const collectedEntries = await Promise.all(
        requested.map(async product => [product, await collectProduct(product, options)]),
    );

    const providers = {};
    for (const [product, { events, status }] of collectedEntries) {
        const prev = previousProviders && previousProviders[product] && Array.isArray(previousProviders[product].events)
            ? previousProviders[product]
            : EMPTY;
        providers[product] = updateProduct(prev, events, status, nowSec);
    }
    return providers;
}
