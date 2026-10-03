import { ROOMS, earnedStars } from './rooms.js';
export const PROGRESS_KEY = 'dotfall.rooms.v1';
export function readProgress(storage) {
    const result = { stars: {}, best: {} };
    try {
        const data = JSON.parse(storage.getItem(PROGRESS_KEY) ?? '{}');
        for (const room of ROOMS) {
            const star = data?.stars?.[room.id], best = data?.best?.[room.id];
            if (Number.isInteger(star) && star >= 1 && star <= 3)
                result.stars[room.id] = star;
            if (Number.isSafeInteger(best) && best >= 0)
                result.best[room.id] = best;
        }
    }
    catch { }
    return result;
}
export function unlocked(progress, index) { return index === 0 || Boolean(progress.stars[ROOMS[index - 1]?.id]); }
export function saveWin(storage, progress, room, round) {
    if (round.outcome !== 'won')
        return true;
    progress.stars[room.id] = Math.max(progress.stars[room.id] ?? 0, earnedStars(room, round));
    progress.best[room.id] = Math.max(progress.best[room.id] ?? 0, round.score);
    try {
        storage.setItem(PROGRESS_KEY, JSON.stringify(progress));
        return true;
    }
    catch {
        return false;
    }
}
