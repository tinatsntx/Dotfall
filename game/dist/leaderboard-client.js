import { RULES_VERSION } from './gameplay.js';
import { recordRoom } from './replay.js';
export const PENDING_KEY = 'dotfall.pending-win.v2';
async function leaderboardRequest(path, options = {}) {
    const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(5000), ...options });
    const data = await response.json();
    if (!response.ok)
        throw Error(typeof data.error === 'string' ? data.error : 'Leaderboard unavailable. Please try again.');
    return data;
}
export const getSession = () => leaderboardRequest('/api/session');
export const getBoard = (roomId) => leaderboardRequest(`/api/leaderboard?room=${encodeURIComponent(roomId)}&version=${encodeURIComponent(RULES_VERSION)}`);
export const submitWin = (record) => leaderboardRequest('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record) });
export const deleteMyScores = () => leaderboardRequest('/api/my-score', { method: 'DELETE' });
export function rememberWin(storage, record) { try {
    storage.setItem(PENDING_KEY, JSON.stringify(record));
    return true;
}
catch {
    return false;
} }
export function pendingWin(storage) {
    try {
        const data = JSON.parse(storage.getItem(PENDING_KEY) ?? 'null');
        return recordRoom(data) ? data : null;
    }
    catch {
        return null;
    }
}
export function forgetWin(storage) { try {
    storage.removeItem(PENDING_KEY);
}
catch { } }
export const getProfile = () => leaderboardRequest('/api/profile');
export const putProfile = (progress) => leaderboardRequest('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(progress) });
export const clockRequest = (data) => leaderboardRequest('/api/clock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
