import { takeShot, missShot } from './engine.js';
import { simulateShot } from './physics.js';
import { bumpersAt, ringAt } from './rooms.js';
export const RULES_VERSION = '4-arcade';
// The lit ring is a skill shot: the dot's center must pass through its middle.
export const RING_RADIUS = .1, RING_BONUS = 25;
// A shot is its plunger power and nothing else.
export function validAim(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return false;
    const a = value;
    return Object.keys(a).length === 1 && Number.isFinite(a.power) && a.power >= 0 && a.power <= 100;
}
export function ringPass(shot, ring) {
    if (!ring)
        return null;
    for (let i = 1; i < shot.path.length; i++) {
        const a = shot.path[i - 1], b = shot.path[i], dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
        const along = length ? Math.max(0, Math.min(1, ((ring.x - a.x) * dx + (ring.y - a.y) * dy) / length)) : 0;
        if (Math.hypot(a.x + dx * along - ring.x, a.y + dy * along - ring.y) <= RING_RADIUS)
            return b;
    }
    return null;
}
// Whole-percent pulls that thread the ring on this board, for the plunger gauge.
export function ringPulls(round, room) {
    const ring = ringAt(room, round.shots), bumpers = bumpersAt(room, round.shots), pulls = [];
    if (ring)
        for (let power = 0; power <= 100; power++)
            if (ringPass(simulateShot(round.board, { power }, bumpers), ring))
                pulls.push(power);
    return pulls;
}
export function fireShot(round, room, aim) {
    if (!validAim(aim) || round.outcome !== 'playing')
        return null;
    const shot = simulateShot(round.board, aim, bumpersAt(room, round.shots)), ring = ringPass(shot, ringAt(room, round.shots));
    // The ring pays as the dot passes, before it lands and before any cascade.
    const paid = ring ? { ...round, score: round.score + RING_BONUS } : round;
    const banked = shot.collisions.some(hit => hit.target === 'bumper');
    const turn = shot.column === null ? null : takeShot(paid, shot.column, room, banked);
    const state = turn?.state ?? missShot(paid, room);
    return state ? { shot, turn, state, ring } : null;
}
