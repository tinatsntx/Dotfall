import { ROOMS, earnedStars } from './rooms.js';
import { dailyDate, dayNumber } from './daily.js';
export const PROGRESS_KEY = 'dotfall.rooms.v1';
export const emptyProgress = () => ({ stars: {}, best: {}, daily: {}, streak: { last: '', count: 0, best: 0 }, endless: 0, wear: { hat: 'none', cabinet: 'lavender' } });
const whole = (value, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= 0 && value <= max ? value : 0;
export function readProgress(storage) {
    const result = emptyProgress();
    try {
        const data = JSON.parse(storage.getItem(PROGRESS_KEY) ?? '{}');
        for (const room of ROOMS) {
            const star = data?.stars?.[room.id], best = data?.best?.[room.id];
            if (Number.isInteger(star) && star >= 1 && star <= 3)
                result.stars[room.id] = star;
            if (Number.isSafeInteger(best) && best >= 0)
                result.best[room.id] = best;
        }
        for (const [date, star] of Object.entries(data?.daily ?? {}).slice(-400))
            if (dayNumber(date) !== null && whole(star, 3))
                result.daily[date] = star;
        if (dayNumber(String(data?.streak?.last)) !== null)
            result.streak = { last: data.streak.last, count: whole(data.streak.count), best: whole(data.streak.best) };
        result.endless = whole(data?.endless);
        if (typeof data?.wear?.hat === 'string')
            result.wear.hat = data.wear.hat;
        if (typeof data?.wear?.cabinet === 'string')
            result.wear.cabinet = data.wear.cabinet;
    }
    catch { }
    return result;
}
export function unlocked(progress, index) { return index === 0 || Boolean(progress.stars[ROOMS[index - 1]?.id]); }
// Every star ever earned: the best in each room plus the best on each daily.
export function lifetimeStars(progress) {
    return [...Object.values(progress.stars), ...Object.values(progress.daily)].reduce((sum, stars) => sum + stars, 0);
}
// A streak is alive today if the last daily win was today or yesterday.
export function liveStreak(progress, today) {
    const now = dayNumber(today), last = dayNumber(progress.streak.last);
    return now !== null && last !== null && now - last >= 0 && now - last <= 1 ? progress.streak.count : 0;
}
export function store(storage, progress) {
    try {
        storage.setItem(PROGRESS_KEY, JSON.stringify(progress));
        return true;
    }
    catch {
        return false;
    }
}
export function saveWin(storage, progress, room, round, timed = true) {
    const date = dailyDate(room.id);
    if (room.endless) {
        if (round.outcome === 'playing')
            return true;
        progress.endless = Math.max(progress.endless, round.score);
    }
    else if (round.outcome !== 'won')
        return true;
    else if (date) {
        if (!progress.daily[date]) {
            const day = dayNumber(date), last = dayNumber(progress.streak.last), next = last !== null && day - last === 1 ? progress.streak.count + 1 : 1;
            if (last === null || day > last)
                progress.streak = { last: date, count: next, best: Math.max(progress.streak.best, next) };
        }
        progress.daily[date] = Math.max(progress.daily[date] ?? 0, Math.min(earnedStars(room, round), timed ? 3 : 2));
    }
    else {
        progress.stars[room.id] = Math.max(progress.stars[room.id] ?? 0, Math.min(earnedStars(room, round), timed ? 3 : 2));
        progress.best[room.id] = Math.max(progress.best[room.id] ?? 0, round.score);
    }
    return store(storage, progress);
}
