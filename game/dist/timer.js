import { ROOMS } from './rooms.js';
import { DAILY } from './daily-table.js';
import { dailyDate, dayNumber } from './daily.js';
export function timeTarget(room) {
    if (room.endless)
        return null;
    const date = dailyDate(room.id);
    if (date) {
        const day = dayNumber(date);
        return day === null ? null : DAILY[day % DAILY.length].par * 10000;
    }
    const index = ROOMS.findIndex(r => r.id === room.id);
    return index < 2 ? 120000 : index < 4 ? 100000 : 80000;
}
export const withinTime = (room, elapsed) => timeTarget(room) === null || elapsed <= timeTarget(room);
export const formatTime = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
// Monotonic aiming time. Flight, cascades and completed rounds explicitly pause it.
export class AimClock {
    now;
    accumulated = 0;
    since = null;
    constructor(now = () => performance.now()) {
        this.now = now;
    }
    start() { if (this.since === null)
        this.since = this.now(); }
    pause() { if (this.since !== null) {
        this.accumulated += Math.max(0, this.now() - this.since);
        this.since = null;
    } }
    elapsed() { return Math.round(this.accumulated + (this.since === null ? 0 : Math.max(0, this.now() - this.since))); }
    minimum(ms) { this.accumulated = Math.max(this.accumulated, ms); }
    reset() { this.accumulated = 0; this.since = null; }
}
