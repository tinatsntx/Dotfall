import { CLASSIC_RULES } from './engine.js';
import { BUMPERS } from './physics.js';
export const ROOMS = [
    { id: 'drop', name: 'The Drop Room', board: ['.......', '.......', '.......', '.......', '.......', '.......', '.BBB...', '.RRR...'], queue: 'RBGYRBGRYB', leftovers: ['', '', '', '', '', '', ''], goals: { R: 4, B: 4 }, shots: 10, bumpers: [], stars: { shotsLeft: 6, score: 80 } },
    { id: 'bank', name: 'The Bank Room', board: ['.......', '.......', '.......', '.BBB...', '.RRRBGY', 'GYBGYBG', 'YBGYBGY', 'BGYBGYR'], queue: 'RYGBGYRBRYGB', leftovers: ['YRYGBY', 'YYBGRY', 'GRGYYG', 'RGYRBY', 'BBRYGR', 'RYRBBR', 'GGYBRR'], goals: { R: 5, B: 5, G: 5 }, shots: 12, bumpers: [{ x: 4.85, y: -1.05, r: .38 }], stars: { shotsLeft: 4, score: 500 } },
    { id: 'rebound', name: 'The Rebound Room', ...CLASSIC_RULES, bumpers: BUMPERS, stars: { shotsLeft: 6, score: 580 } },
    { id: 'tight', name: 'The Tight Room', board: ['.......', '.......', '.....GY', '.BBB.BG', '.RRRBGY', 'GYBGYBG', 'YBGYBGY', 'BGYBGYG'], queue: 'RYGBGYRBRYGB', leftovers: ['YRYGBY', 'YYBGRY', 'GRGYYG', 'RGYRBY', 'BBRYGR', 'RYRBBR', 'GGYBRR'], goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 12, bumpers: BUMPERS, stars: { shotsLeft: 3, score: 600 } },
    { id: 'pinball', name: 'The Pinball Room', board: ['.......', '.......', '.......', '...BBB.', 'YGBRRR.', 'GBYGBYG', 'YGBYGBY', 'GYGBYGB'], queue: 'RYGBGYRBRYGGBY', leftovers: ['GGYBRR', 'RYRBBR', 'BBRYGR', 'RGYRBY', 'GRGYYG', 'YYBGRY', 'YRYGBY'], goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 14, bumpers: [...BUMPERS, { x: 1.9, y: -2.05, r: .3 }], stars: { shotsLeft: 4, score: 650 } }
];
export function roomById(id) { return ROOMS.find(room => room.id === id); }
export function earnedStars(room, round) {
    if (round.outcome !== 'won')
        return 0;
    return round.score >= room.stars.score ? 3 : room.shots - round.shots >= room.stars.shotsLeft ? 2 : 1;
}
