import { RULES_VERSION, validAim } from './gameplay.js';
import { roomById } from './rooms.js';
export const PENDING_KEY = 'dotfall.pending-win.v2';
async function leaderboardRequest(path, options = {}) {
    const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options });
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
        const data = JSON.parse(storage.getItem(PENDING_KEY) ?? 'null'), room = roomById(data?.roomId);
        if (!data || !room || data.rulesVersion !== RULES_VERSION || data.assisted !== false || !Array.isArray(data.shots) || !data.shots.length || data.shots.length > room.shots || !data.shots.every(validAim))
            return null;
        return data;
    }
    catch {
        return null;
    }
}
export function forgetWin(storage) { try {
    storage.removeItem(PENDING_KEY);
}
catch { } }
