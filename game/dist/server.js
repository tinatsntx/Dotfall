import { readBoard, saveBest, removeScores } from './database.js';
import { replayWin } from './replay.js';
import { roomById } from './rooms.js';
import { RULES_VERSION } from './gameplay.js';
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
            return json({ signedIn: Boolean(email), displayName: email ? displayName(request.headers) : null, rulesVersion: RULES_VERSION });
        if (!['/api/leaderboard', '/api/score', '/api/my-score'].includes(path))
            return json({ error: 'Not found' }, 404);
        if ((path === '/api/leaderboard' && request.method !== 'GET') || (path === '/api/score' && request.method !== 'POST') || (path === '/api/my-score' && request.method !== 'DELETE'))
            return json({ error: 'Method not allowed' }, 405);
        if (request.method !== 'GET') {
            if (!email)
                return json({ error: 'Sign in with ChatGPT to save or remove a score.' }, 401);
            if (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site')
                return json({ error: 'Same-origin request required.' }, 403);
        }
        if (!env.DB)
            return json({ error: 'Leaderboard unavailable. You can still play.' }, 503);
        try {
            if (path === '/api/my-score') {
                await removeScores(env.DB, email);
                return json({ removed: true });
            }
            if (path === '/api/leaderboard') {
                const room = roomById(url.searchParams.get('room'));
                if (!room || url.searchParams.get('version') !== RULES_VERSION)
                    return json({ error: 'Unknown room or rules version.' }, 400);
                return json(await readBoard(env.DB, room.id, RULES_VERSION, email));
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
                return json({ error: 'Only a complete, unassisted win under the current rules can be ranked.' }, 422);
            const { room, state, record } = verified;
            const newBest = await saveBest(env.DB, email, displayName(request.headers), record, state.score, room.shots - state.shots);
            return json({ newBest, ...await readBoard(env.DB, room.id, RULES_VERSION, email) });
        }
        catch {
            console.error('Dotfall leaderboard storage operation failed');
            return json({ error: 'Leaderboard unavailable. Please try again.' }, 503);
        }
    } };
