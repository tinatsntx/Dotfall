import { readBoard, saveBest, removeScores } from './database.js';
import { replayWin } from './replay.js';
import { roomById, dailyDate, dayNumber } from './daily.js';
import { readProfile, saveProfile, saveHistory, accountKey } from './account-server.js';
import { updateClock, verifiedTime } from './clock-server.js';
import { withinTime, timeTarget } from './timer.js';
import { RULES_VERSION } from './gameplay.js';
import { readActivity, recordActivity } from './activity-server.js';
function json(data, status = 200) { return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } }); }
export function displayName(headers) {
    let name = headers.get('oai-authenticated-user-full-name') ?? '';
    if (headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
        try {
            name = decodeURIComponent(name);
        }
        catch {
            name = '';
        }
    }
    const parts = name.normalize('NFC').trim().split(/\s+/).filter(Boolean);
    if (!parts.length || parts.some(p => !/^\p{L}[\p{L}\p{M}'’.-]*$/u.test(p)) || name.length > 160)
        return 'Signed-in player';
    return parts.length === 1 ? parts[0] : `${parts[0]} ${Array.from(parts.at(-1))[0]}.`;
}
function emailKey(headers) { const email = headers.get('oai-authenticated-user-email')?.trim(); return email && email.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null; }
async function boundedJson(request) {
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
        throw Error('Invalid record');
    const reader = request.body?.getReader();
    if (!reader)
        throw Error('Invalid record');
    const chunks = [];
    let length = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done)
            break;
        length += value.length;
        if (length > 16384) {
            await reader.cancel();
            throw Error('Invalid record');
        }
        chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let cursor = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, cursor);
        cursor += chunk.length;
    }
    return JSON.parse(new TextDecoder().decode(bytes));
}
export default { async fetch(request, env) {
        const url = new URL(request.url), path = url.pathname, email = emailKey(request.headers);
        if (!path.startsWith('/api/'))
            return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Assets unavailable', { status: 503 });
        if (path === '/api/session' && request.method === 'GET')
            return json({ signedIn: Boolean(email), displayName: email ? displayName(request.headers) : null, rulesVersion: RULES_VERSION, ...(email ? { accountKey: await accountKey(email) } : {}) });
        if (!['/api/leaderboard', '/api/score', '/api/my-score', '/api/profile', '/api/clock', '/api/activity'].includes(path))
            return json({ error: 'Not found' }, 404);
        if (path === '/api/activity' && !['GET', 'POST'].includes(request.method))
            return json({ error: 'Method not allowed' }, 405);
        if (path === '/api/profile' && !email)
            return json({ error: 'Sign in with ChatGPT for cloud saves and history.' }, 401);
        if ((path === '/api/clock' && request.method !== 'POST') || (path === '/api/profile' && !['GET', 'PUT'].includes(request.method)) || (path === '/api/leaderboard' && request.method !== 'GET') || (path === '/api/score' && request.method !== 'POST') || (path === '/api/my-score' && request.method !== 'DELETE'))
            return json({ error: 'Method not allowed' }, 405);
        if (request.method !== 'GET') {
            if (!email && path !== '/api/clock' && path !== '/api/activity')
                return json({ error: 'Sign in with ChatGPT to save or remove a score.' }, 401);
            if (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site')
                return json({ error: 'Same-origin request required.' }, 403);
        }
        if (!env.DB)
            return json({ error: 'Leaderboard unavailable. You can still play.' }, 503);
        try {
            if (path === '/api/activity') {
                if (request.method === 'GET') {
                    const id = url.searchParams.get('room'), known = id === 'endless' ? id : roomById(id)?.id;
                    if (!known || url.searchParams.get('version') !== RULES_VERSION)
                        return json({ error: 'Unknown room or rules version.' }, 400);
                    return json(await readActivity(env.DB, known));
                }
                let data;
                try {
                    data = await boundedJson(request);
                }
                catch {
                    return json({ error: 'Invalid request.' }, 400);
                }
                try {
                    return json(await recordActivity(env.DB, data));
                }
                catch (e) {
                    return json({ error: e instanceof Error ? e.message : 'Activity unavailable.' }, 400);
                }
            }
            if (path === '/api/profile' && request.method === 'GET')
                return json(await readProfile(env.DB, email));
            if (path === '/api/profile' || path === '/api/clock') {
                let data;
                try {
                    data = await boundedJson(request);
                }
                catch {
                    return json({ error: 'Invalid request.' }, 400);
                }
                try {
                    return json(path === '/api/clock' ? await updateClock(env.DB, email, data) : await saveProfile(env.DB, email, data));
                }
                catch (e) {
                    return json({ error: e instanceof Error ? e.message : 'Save unavailable.' }, 400);
                }
            }
            if (path === '/api/my-score') {
                await removeScores(env.DB, email);
                return json({ removed: true });
            }
            if (path === '/api/leaderboard') {
                const id = url.searchParams.get('room'), known = id === 'endless' ? id : roomById(id)?.id;
                if (!known || url.searchParams.get('version') !== RULES_VERSION)
                    return json({ error: 'Unknown room or rules version.' }, 400);
                return json(await readBoard(env.DB, known, RULES_VERSION, email));
            }
            let payload;
            try {
                payload = await boundedJson(request);
            }
            catch {
                return json({ error: 'Invalid shot record.' }, 400);
            }
            const verified = replayWin(payload);
            if (!verified)
                return json({ error: 'Only a complete, unassisted run under the current rules can be ranked.' }, 422);
            const { room, state, record } = verified, date = dailyDate(room.id);
            // A daily room is named by the calendar day where the player is, so allow a day either side of the server.
            if (date && Math.abs(dayNumber(date) - Math.floor(Date.now() / 864e5)) > 1)
                return json({ error: 'That daily room has closed.' }, 422);
            // An endless run ranks by score, then by how many shots it lasted.
            const elapsed = await verifiedTime(env.DB, email, record), ranked = timeTarget(room) === null || (elapsed !== null && withinTime(room, elapsed));
            await saveHistory(env.DB, email, room, state, record, elapsed, ranked);
            const newBest = ranked && await saveBest(env.DB, email, displayName(request.headers), record, state.score, room.endless ? state.shots : room.shots - state.shots);
            return json({ newBest, ranked, profile: await readProfile(env.DB, email), ...await readBoard(env.DB, room.id, RULES_VERSION, email) });
        }
        catch {
            console.error('Dotfall leaderboard storage operation failed');
            return json({ error: 'Leaderboard unavailable. Please try again.' }, 503);
        }
    } };
