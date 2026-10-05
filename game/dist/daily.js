import { COLORS, WIDTH, HEIGHT, findMatches, fromRows, toRows } from './engine.js';
import { ROOMS, LAYOUTS } from './rooms.js';
import { DAILY } from './daily-table.js';
// Daily and endless rooms are built from a seed, so the page and the server
// always agree on the board without sharing anything but the seed or the date.
function seeded(seed) { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fill(next, heights) {
    const board = Array.from({ length: WIDTH }, () => []);
    for (let row = 0; row < HEIGHT; row++)
        for (let c = 0; c < WIDTH; c++) {
            if (heights[c] <= row)
                continue;
            const first = Math.floor(next() * 4);
            for (let turn = 0; turn < 4; turn++) {
                board[c][row] = COLORS[(first + turn) % 4];
                if (!findMatches(board).length)
                    break;
            }
        }
    return toRows(board);
}
const colors = (next, length) => Array.from({ length }, () => COLORS[Math.floor(next() * 4)]).join('');
export const DAILY_SHOTS = 14, ENDLESS_SHOTS = 300;
// Daily boards start from a few proven shapes (a, b, c, d stand for the four
// colors), then the seed recolors, mirrors, and tops them up, and deals a fresh
// queue and fresh refills.
const SHAPES = [
    ['.bbb...', '.aaabcd', 'cdbcdbc', 'dbcdbcd', 'bcdbcdc'],
    ['.bbb...', '.aaabcd', 'cdbcdbc', 'dbcdbcd', 'bcdbcda'],
    ['..dd...', '.caabcd', 'cdbcdbc', 'dbcdbcd', 'bcdbcdc'],
    ['.b.....', '.bca...', '.aacbcd', 'cdbcdbc', 'dbcdbcd', 'bcdbcdc']
];
function shuffled(next, items) { const out = [...items]; for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(next() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
} return out; }
export function seededRoom(seed) {
    const next = seeded(seed), paint = shuffled(next, COLORS), mirror = next() < .5;
    const rows = SHAPES[Math.floor(next() * SHAPES.length)].map(row => [...row].map(ch => ch === '.' ? ch : paint['abcd'.indexOf(ch)]).join('')).map(row => mirror ? [...row].reverse().join('') : row);
    const board = fromRows([...Array(HEIGHT - rows.length).fill('.......'), ...rows]);
    // Up to two extra dots land on top, wherever they do not already complete a line.
    for (let extra = Math.floor(next() * 3); extra > 0; extra--) {
        const c = Math.floor(next() * WIDTH), first = Math.floor(next() * 4);
        if (board[c].length > 5)
            continue;
        for (let turn = 0; turn < 4; turn++) {
            board[c].push(COLORS[(first + turn) % 4]);
            if (!findMatches(board).length)
                break;
            board[c].pop();
        }
    }
    // The queue is three of each color shuffled, then two more, led by the color that finishes the first line.
    const rest = [...shuffled(next, [...COLORS, ...COLORS, ...COLORS]), ...colors(next, DAILY_SHOTS - 12)], lead = rest.indexOf(paint[0]);
    [rest[0], rest[lead]] = [rest[lead], rest[0]];
    const leftovers = Array.from({ length: WIDTH }, () => colors(next, 6)), goal = 5 + Math.floor(next() * 2), skip = next() < .35 ? Math.floor(next() * 4) : -1, goals = {};
    for (const [k, c] of COLORS.entries())
        if (k !== skip)
            goals[c] = goal;
    return { board: toRows(board), queue: rest.join(''), leftovers, goals, shots: DAILY_SHOTS, ...LAYOUTS[Math.floor(next() * LAYOUTS.length)] };
}
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export function dayNumber(date) {
    const m = DAY.exec(date);
    if (!m)
        return null;
    const time = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])), back = new Date(time);
    return back.getUTCFullYear() === Number(m[1]) && back.getUTCMonth() === Number(m[2]) - 1 && back.getUTCDate() === Number(m[3]) ? Math.round(time / 864e5) : null;
}
// The player's own calendar day names the room, so it changes at their midnight.
export function localDate(now = new Date()) {
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export const dailyDate = (id) => id.startsWith('daily-') ? id.slice(6) : null;
export function dailyRoom(date) {
    const day = dayNumber(date);
    if (day === null || !DAILY.length)
        return undefined;
    const entry = DAILY[day % DAILY.length], base = seededRoom(entry.seed);
    return { ...base, id: `daily-${date}`, name: 'The Daily Room', stars: { shotsLeft: Math.max(1, base.shots - entry.par - 2), score: entry.gold } };
}
export function endlessRoom(seed) {
    const next = seeded(seed);
    return { id: 'endless', name: 'The Endless Room', board: fill(next, Array(WIDTH).fill(4)), queue: '', leftovers: [], goals: {}, shots: ENDLESS_SHOTS, ...LAYOUTS[1], stars: { shotsLeft: 0, score: Number.MAX_SAFE_INTEGER }, endless: { seed } };
}
export const validSeed = (seed) => Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31;
export function roomById(id) {
    if (typeof id !== 'string')
        return undefined;
    const date = dailyDate(id);
    return date ? dailyRoom(date) : ROOMS.find(room => room.id === id);
}
