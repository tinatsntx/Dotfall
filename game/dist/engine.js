export const COLORS = ['R', 'B', 'G', 'Y'];
export const INITIAL_ROWS = ['.......', '.......', '.......', '.BBB...', '.RRRBGY', 'GYBGYBG', 'YBGYBGY', 'BGYBGYG'];
export const QUEUE = 'RYGBGYRBRYGGBYBR';
export const RESERVES = ['YRYGBY', 'YYBGRY', 'GRGYYG', 'RGYRBY', 'BBRYGR', 'RYRBBR', 'GGYBRR'];
export const WIDTH = 7, HEIGHT = 8, GOAL = 6, SHOTS = 16;
export const CLASSIC_RULES = { board: INITIAL_ROWS, queue: QUEUE, leftovers: RESERVES, goals: { R: GOAL, B: GOAL, G: GOAL, Y: GOAL }, shots: SHOTS };
export const cloneBoard = (board) => board.map(c => [...c]);
export const colorOf = (piece) => piece.toUpperCase();
export const isLocked = (piece) => piece !== piece.toUpperCase();
export function streamColor(seed, stream, index) {
    let h = (seed ^ Math.imul(stream + 1, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    h ^= h >>> 16;
    return COLORS[(h >>> 0) % 4];
}
export function queuedPiece(rules, index) {
    return rules.endless ? streamColor(rules.endless.seed, WIDTH, index) : rules.queue[index];
}
export function waitingPiece(rules, column, cursor) {
    return rules.endless ? streamColor(rules.endless.seed, column, cursor) : rules.leftovers[column]?.[cursor];
}
export function fromRows(rows) {
    return Array.from({ length: WIDTH }, (_, c) => rows.slice().reverse().flatMap(row => row[c] === '.' ? [] : [row[c]]));
}
export function toRows(board) {
    return Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (_, c) => board[c][HEIGHT - 1 - y] ?? '.').join(''));
}
export function newRound(rules = CLASSIC_RULES) {
    return { board: fromRows(rules.board), cursors: Array(WIDTH).fill(0), shots: 0, score: 0, collected: { R: 0, B: 0, G: 0, Y: 0 }, outcome: 'playing' };
}
export function findMatches(board) {
    const found = new Map();
    const at = (c, r) => { const piece = board[c]?.[r]; return piece && colorOf(piece); };
    for (let c = 0; c < WIDTH; c++)
        for (let r = 0; r < board[c].length; r++) {
            const color = at(c, r);
            for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
                if (at(c - dc, r - dr) === color)
                    continue;
                const line = [];
                for (let x = c, y = r; x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && at(x, y) === color; x += dc, y += dr)
                    line.push({ column: x, row: y });
                if (line.length >= 4)
                    for (const cell of line)
                        found.set(`${cell.column}:${cell.row}`, cell);
            }
        }
    return [...found.values()];
}
export function removeAndFall(board, cells) {
    const removal = new Set(cells.map(cell => `${cell.column}:${cell.row}`));
    return board.map((column, c) => column.filter((_, r) => !removal.has(`${c}:${r}`)));
}
export function refill(board, cursors, leftovers = RESERVES) {
    return refillFrom(board, cursors, { ...CLASSIC_RULES, leftovers });
}
function refillFrom(board, cursors, rules) {
    const added = [];
    for (let c = 0; c < WIDTH; c++)
        for (let piece = waitingPiece(rules, c, cursors[c]); board[c].length < 4 && piece; piece = waitingPiece(rules, c, cursors[c])) {
            added.push({ column: c, row: board[c].length });
            board[c].push(piece);
            cursors[c]++;
        }
    return added;
}
export function outcome(state, rules = CLASSIC_RULES) {
    // An endless run is over when a stack reaches the top; it is never "won".
    if (rules.endless)
        return state.shots >= rules.shots || state.board.some(c => c.length >= HEIGHT) ? 'lost' : 'playing';
    if (COLORS.every(c => state.collected[c] >= (rules.goals[c] ?? 0)))
        return 'won';
    return state.shots >= rules.shots || state.board.every(c => c.length >= HEIGHT) ? 'lost' : 'playing';
}
export function takeShot(original, column, rules = CLASSIC_RULES, bumperHit = false) {
    if (original.outcome !== 'playing' || original.shots >= rules.shots || !Number.isInteger(column) || column < 0 || column >= WIDTH || original.board[column].length >= HEIGHT)
        return null;
    const state = { ...original, board: cloneBoard(original.board), cursors: [...original.cursors], collected: { ...original.collected } };
    const color = queuedPiece(rules, state.shots++);
    const frames = [];
    let wave = bumperHit ? 1 : 0;
    const frame = (kind, cells = [], unlocked = []) => frames.push({ kind, board: cloneBoard(state.board), cells: cells.map(c => ({ ...c })), unlocked: unlocked.map(c => ({ ...c })), wave, score: state.score, collected: { ...state.collected } });
    state.board[column].push(color);
    frame('placed', [{ column, row: state.board[column].length - 1 }]);
    // The cap only guards an endless stream against an unlucky run of refills.
    for (let pass = 0; pass < 80; pass++) {
        const matches = findMatches(state.board);
        if (matches.length) {
            wave++;
            const locked = matches.filter(({ column: c, row: r }) => isLocked(state.board[c][r])), cleared = matches.filter(({ column: c, row: r }) => !isLocked(state.board[c][r]));
            for (const { column: c, row: r } of cleared)
                state.collected[colorOf(state.board[c][r])]++;
            state.score += matches.length * 10 * wave;
            frame('clear', cleared, locked);
            for (const { column: c, row: r } of locked)
                state.board[c][r] = colorOf(state.board[c][r]);
            state.board = removeAndFall(state.board, cleared);
            frame('gravity');
            continue;
        }
        const added = refillFrom(state.board, state.cursors, rules);
        if (added.length)
            frame('refill', added);
        if (!findMatches(state.board).length)
            break;
    }
    state.outcome = outcome(state, rules);
    return { state, frames, column, color };
}
// A fired physical shot can miss: it spends its queued piece without a refill.
export function missShot(original, rules = CLASSIC_RULES) {
    if (original.outcome !== 'playing' || original.shots >= rules.shots)
        return null;
    const state = { ...original, board: cloneBoard(original.board), cursors: [...original.cursors], collected: { ...original.collected }, shots: original.shots + 1 };
    state.outcome = outcome(state, rules);
    return state;
}
