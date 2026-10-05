// src/database.ts
async function readBoard(db, roomId, version, email) {
  const ranked = `SELECT email, display_name, score, shots_left, ROW_NUMBER() OVER (ORDER BY score DESC, shots_left DESC, achieved_at ASC, rowid ASC) AS rank, COUNT(*) OVER () AS total FROM room_scores WHERE room_id=? AND rules_version=?`;
  const top = db.prepare(`WITH ranked AS (${ranked}) SELECT rank, display_name AS name, score, shots_left AS shotsLeft FROM ranked ORDER BY rank LIMIT 10`).bind(roomId, version);
  const own = email ? db.prepare(`WITH ranked AS (${ranked}) SELECT rank, score AS bestScore, shots_left AS shotsLeft, total FROM ranked WHERE email=?`).bind(roomId, version, email) : db.prepare("SELECT NULL WHERE 0");
  const total = db.prepare("SELECT COUNT(*) AS total FROM room_scores WHERE room_id=? AND rules_version=?").bind(roomId, version);
  const results = await db.batch([top, own, total]);
  return { top: results[0].results, personal: results[1].results[0] ?? null, total: Number(results[2].results[0]?.total ?? 0) };
}
async function saveBest(db, email, name, record, score, shotsLeft) {
  const result = await db.prepare(`INSERT INTO room_scores (email,room_id,rules_version,display_name,score,shots_left,achieved_at,shot_record)
 VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(email,room_id,rules_version) DO UPDATE SET
 display_name=excluded.display_name,score=excluded.score,shots_left=excluded.shots_left,achieved_at=excluded.achieved_at,shot_record=excluded.shot_record
 WHERE excluded.score>room_scores.score OR (excluded.score=room_scores.score AND excluded.shots_left>room_scores.shots_left)
 RETURNING score`).bind(email, record.roomId, record.rulesVersion, name, score, shotsLeft, Date.now(), JSON.stringify(record.seed === void 0 ? record.shots : { seed: record.seed, shots: record.shots })).all();
  return result.results.length > 0;
}
async function removeScores(db, email) {
  await db.prepare("DELETE FROM room_scores WHERE email=?").bind(email).run();
}

// src/engine.ts
var COLORS = ["R", "B", "G", "Y"];
var INITIAL_ROWS = [".......", ".......", ".......", ".BBB...", ".RRRBGY", "GYBGYBG", "YBGYBGY", "BGYBGYG"];
var QUEUE = "RYGBGYRBRYGGBYBR";
var RESERVES = ["YRYGBY", "YYBGRY", "GRGYYG", "RGYRBY", "BBRYGR", "RYRBBR", "GGYBRR"];
var WIDTH = 7;
var HEIGHT = 8;
var GOAL = 6;
var SHOTS = 16;
var CLASSIC_RULES = { board: INITIAL_ROWS, queue: QUEUE, leftovers: RESERVES, goals: { R: GOAL, B: GOAL, G: GOAL, Y: GOAL }, shots: SHOTS };
var cloneBoard = (board) => board.map((c) => [...c]);
var colorOf = (piece) => piece.toUpperCase();
var isLocked = (piece) => piece !== piece.toUpperCase();
function streamColor(seed, stream, index) {
  let h = (seed ^ Math.imul(stream + 1, 2654435761) ^ Math.imul(index + 1, 2246822507)) >>> 0;
  h = Math.imul(h ^ h >>> 16, 2146121005);
  h = Math.imul(h ^ h >>> 15, 2221713035);
  h ^= h >>> 16;
  return COLORS[(h >>> 0) % 4];
}
function queuedPiece(rules, index) {
  return rules.endless ? streamColor(rules.endless.seed, WIDTH, index) : rules.queue[index];
}
function waitingPiece(rules, column, cursor) {
  return rules.endless ? streamColor(rules.endless.seed, column, cursor) : rules.leftovers[column]?.[cursor];
}
function fromRows(rows) {
  return Array.from({ length: WIDTH }, (_, c) => rows.slice().reverse().flatMap((row) => row[c] === "." ? [] : [row[c]]));
}
function toRows(board) {
  return Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (_2, c) => board[c][HEIGHT - 1 - y] ?? ".").join(""));
}
function newRound(rules = CLASSIC_RULES) {
  return { board: fromRows(rules.board), cursors: Array(WIDTH).fill(0), shots: 0, score: 0, collected: { R: 0, B: 0, G: 0, Y: 0 }, outcome: "playing" };
}
function findMatches(board) {
  const found = /* @__PURE__ */ new Map();
  const at = (c, r) => {
    const piece = board[c]?.[r];
    return piece && colorOf(piece);
  };
  for (let c = 0; c < WIDTH; c++) for (let r = 0; r < board[c].length; r++) {
    const color = at(c, r);
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      if (at(c - dc, r - dr) === color) continue;
      const line = [];
      for (let x = c, y = r; x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && at(x, y) === color; x += dc, y += dr) line.push({ column: x, row: y });
      if (line.length >= 4) for (const cell of line) found.set(`${cell.column}:${cell.row}`, cell);
    }
  }
  return [...found.values()];
}
function removeAndFall(board, cells) {
  const removal = new Set(cells.map((cell) => `${cell.column}:${cell.row}`));
  return board.map((column, c) => column.filter((_, r) => !removal.has(`${c}:${r}`)));
}
function refillFrom(board, cursors, rules) {
  const added = [];
  for (let c = 0; c < WIDTH; c++) for (let piece = waitingPiece(rules, c, cursors[c]); board[c].length < 4 && piece; piece = waitingPiece(rules, c, cursors[c])) {
    added.push({ column: c, row: board[c].length });
    board[c].push(piece);
    cursors[c]++;
  }
  return added;
}
function outcome(state, rules = CLASSIC_RULES) {
  if (rules.endless) return state.shots >= rules.shots || state.board.some((c) => c.length >= HEIGHT) ? "lost" : "playing";
  if (COLORS.every((c) => state.collected[c] >= (rules.goals[c] ?? 0))) return "won";
  return state.shots >= rules.shots || state.board.every((c) => c.length >= HEIGHT) ? "lost" : "playing";
}
function takeShot(original, column, rules = CLASSIC_RULES, bumperHit = false) {
  if (original.outcome !== "playing" || original.shots >= rules.shots || !Number.isInteger(column) || column < 0 || column >= WIDTH || original.board[column].length >= HEIGHT) return null;
  const state = { ...original, board: cloneBoard(original.board), cursors: [...original.cursors], collected: { ...original.collected } };
  const color = queuedPiece(rules, state.shots++);
  const frames = [];
  let wave = bumperHit ? 1 : 0;
  const frame = (kind, cells = [], unlocked = []) => frames.push({ kind, board: cloneBoard(state.board), cells: cells.map((c) => ({ ...c })), unlocked: unlocked.map((c) => ({ ...c })), wave, score: state.score, collected: { ...state.collected } });
  state.board[column].push(color);
  frame("placed", [{ column, row: state.board[column].length - 1 }]);
  for (let pass = 0; pass < 80; pass++) {
    const matches = findMatches(state.board);
    if (matches.length) {
      wave++;
      const locked = matches.filter(({ column: c, row: r }) => isLocked(state.board[c][r])), cleared = matches.filter(({ column: c, row: r }) => !isLocked(state.board[c][r]));
      for (const { column: c, row: r } of cleared) state.collected[colorOf(state.board[c][r])]++;
      state.score += matches.length * 10 * wave;
      frame("clear", cleared, locked);
      for (const { column: c, row: r } of locked) state.board[c][r] = colorOf(state.board[c][r]);
      state.board = removeAndFall(state.board, cleared);
      frame("gravity");
      continue;
    }
    const added = refillFrom(state.board, state.cursors, rules);
    if (added.length) frame("refill", added);
    if (!findMatches(state.board).length) break;
  }
  state.outcome = outcome(state, rules);
  return { state, frames, column, color };
}
function missShot(original, rules = CLASSIC_RULES) {
  if (original.outcome !== "playing" || original.shots >= rules.shots) return null;
  const state = { ...original, board: cloneBoard(original.board), cursors: [...original.cursors], collected: { ...original.collected }, shots: original.shots + 1 };
  state.outcome = outcome(state, rules);
  return state;
}

// src/physics.ts
var LANE = { x: 7.8, rest: 3.8, travel: 3, top: -2.1 };
var FIELD = { left: 0.3, right: 6.7, ceiling: -3.4 };
var EXIT = { x: 6.7, y: -3.4 };
var BUMPERS = [{ x: 1.7, y: -0.9, r: 0.36 }, { x: 3, y: -2.2, r: 0.28 }];
var BALL = 0.36;
var SIDE = 0.3;
var clamp = (power) => Math.max(0, Math.min(100, power));
var exitSpeed = (power) => 0.1 + clamp(power) * 0.058;
var compression = (power) => LANE.travel * clamp(power) / 100;
function simulateShot(board, aim, bumpers = BUMPERS) {
  const power = clamp(aim.power), speed = exitSpeed(power), lane = 18 + power * 0.06, gravity = 6.8, dt = 1 / 120;
  let x = LANE.x, y = LANE.rest + compression(power), t = 0;
  const path = [{ x, y, t }], collisions = [];
  let rebounds = 0, bumps = 0;
  for (const rise = y - LANE.top, steps = Math.ceil(rise / 0.3); path.length <= steps; ) {
    y -= rise / steps;
    t += rise / steps / lane;
    path.push({ x, y, t });
  }
  const rx = LANE.x - EXIT.x, ry = LANE.top - EXIT.y, arc = Math.PI / 2 * Math.hypot(rx, ry) / Math.SQRT2;
  for (let i = 1; i <= 16; i++) {
    const turn = i / 16 * Math.PI / 2;
    x = EXIT.x + rx * Math.cos(turn);
    y = LANE.top - ry * Math.sin(turn);
    t += arc / 16 / (lane + (Math.max(speed, 1.4) - lane) * (i - 0.5) / 16);
    path.push({ x, y, t });
  }
  x = EXIT.x;
  y = EXIT.y;
  let vx = -speed, vy = 0;
  const rest = (column) => HEIGHT - board[column].length - 0.5;
  for (let step = 1; step <= 1800; step++) {
    x += vx * dt;
    y += vy * dt + gravity * dt * dt * 0.5;
    vy += gravity * dt;
    t += dt;
    if (y < FIELD.ceiling) {
      y = FIELD.ceiling;
      vy = Math.abs(vy) * 0.78;
      rebounds++;
      collisions.push({ x, y, t, target: "ceiling" });
    }
    if (x < FIELD.left && vx < 0) {
      x = FIELD.left;
      vx = Math.abs(vx) * 0.85;
      rebounds++;
      collisions.push({ x, y, t, target: "rail" });
    } else if (x > FIELD.right && vx > 0) {
      x = FIELD.right;
      vx = -Math.abs(vx) * 0.85;
      rebounds++;
      collisions.push({ x, y, t, target: "rail" });
    }
    for (const [bumper, b] of bumpers.entries()) {
      const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy), r = b.r + BALL;
      if (d < r && d > 1e-3) {
        const nx = dx / d, ny = dy / d, into = vx * nx + vy * ny;
        if (into < 0) {
          const bounce = 1 + 0.78 * Math.max(0.25, 1 - Math.max(0, bumps++ - 3) * 0.2);
          vx -= bounce * into * nx;
          vy -= bounce * into * ny;
          x = b.x + nx * (r + 1e-3);
          y = b.y + ny * (r + 1e-3);
          rebounds++;
          collisions.push({ x, y, t, target: "bumper", bumper });
        }
      }
    }
    const column = Math.max(0, Math.min(WIDTH - 1, Math.floor(x)));
    if (column > 0 && y > rest(column - 1) && x - column < SIDE && vx < 0) {
      x = column + SIDE;
      vx = -vx * 0.35;
    } else if (column < WIDTH - 1 && y > rest(column + 1) && column + 1 - x < SIDE && vx > 0) {
      x = column + 1 - SIDE;
      vx = -vx * 0.35;
    }
    const p = { x, y, t };
    path.push(p);
    if (vy > 0 && y >= rest(column)) {
      if (board[column].length >= HEIGHT) return { column: null, path, reason: "full", impact: p, rebounds, collisions };
      const impact = { x: column + 0.5, y: rest(column), t: t + 0.04 };
      path.push(impact);
      return { column, path, reason: "landed", impact, rebounds, collisions };
    }
  }
  return { column: null, path, reason: "missed", impact: path[path.length - 1], rebounds, collisions };
}

// src/rooms.ts
var bumpersAt = (room, shot) => room.shift ? room.shift[shot % room.shift.length] : room.bumpers;
var ringAt = (room, shot) => room.rings.length ? room.rings[shot % room.rings.length] : null;
var RINGS = [{ x: 5.57, y: -0.65 }, { x: 4.67, y: -1.49 }, { x: 3.99, y: -1.73 }];
var CORNER = [{ x: 1.5, y: -1, r: 0.4 }];
var MID = { x: 4.6, y: -1.2, r: 0.3 };
var LAYOUTS = [
  { bumpers: CORNER, rings: RINGS },
  { bumpers: BUMPERS, rings: RINGS },
  { bumpers: [...BUMPERS, MID], rings: [{ x: 5.57, y: -0.65 }, { x: 4.41, y: -2.37 }, { x: 5.9, y: -2 }] }
];
var ROOMS = [
  { id: "drop", name: "The Drop Room", board: [".......", ".......", ".......", ".......", ".......", "......B", "......B", "RRR...B"], queue: "RBGYRBGRYB", leftovers: ["", "", "", "", "", "", ""], goals: { R: 4, B: 4 }, shots: 10, bumpers: [], rings: [], stars: { shotsLeft: 6, score: 80 } },
  { id: "bank", name: "The Bank Room", board: [".......", ".......", ".......", ".BBB...", ".RRRBGY", "GYBGYBG", "YBGYBGY", "BGYBGYR"], queue: "RYGBGYRBRYGB", leftovers: RESERVES, goals: { R: 5, B: 5, G: 5 }, shots: 12, bumpers: CORNER, rings: RINGS, stars: { shotsLeft: 4, score: 500 } },
  { id: "rebound", name: "The Rebound Room", ...CLASSIC_RULES, bumpers: BUMPERS, rings: RINGS, stars: { shotsLeft: 6, score: 580 } },
  { id: "tight", name: "The Tight Room", board: [".......", ".G...R.", ".Y...Y.", ".B.B.GB", ".RRRBGY", "GYBGYBG", "YBGYBGY", "BGYBGYG"], queue: "RYGBGYRBRYGBGY", leftovers: RESERVES, goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 14, bumpers: CORNER, rings: RINGS, stars: { shotsLeft: 4, score: 700 } },
  { id: "pinball", name: "The Pinball Room", board: [".......", ".......", ".......", "...BBB.", "YGBRRR.", "GBYGBYG", "YGBYGBY", "GYGBYGB"], queue: "RYGBGYRBRYGGBY", leftovers: [...RESERVES].reverse(), goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 14, ...LAYOUTS[2], stars: { shotsLeft: 4, score: 560 } },
  { id: "locked", name: "The Locked Room", board: [".......", ".......", ".......", "...bBB.", "YGBRrR.", "GBYGBYG", "YGbYGBY", "GYGBYGB"], queue: "RBYGGYRBRYGGBYRB", leftovers: [...RESERVES].reverse(), goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 16, bumpers: CORNER, rings: RINGS, stars: { shotsLeft: 3, score: 800 } },
  { id: "shift", name: "The Shifting Room", board: [".......", ".......", ".......", "..YY...", ".GRRBGY", "GYBGYBG", "YBGYBGY", "BGYBGYG"], queue: "YRGBGYRBRYGGBY", leftovers: RESERVES, goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 14, bumpers: CORNER, shift: [CORNER, [MID]], rings: [RINGS[0], RINGS[2]], stars: { shotsLeft: 3, score: 1100 } }
];

// src/gameplay.ts
var RULES_VERSION = "4-arcade";
var RING_RADIUS = 0.1;
var RING_BONUS = 25;
function validAim(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const a = value;
  return Object.keys(a).length === 1 && Number.isFinite(a.power) && a.power >= 0 && a.power <= 100;
}
function ringPass(shot, ring) {
  if (!ring) return null;
  for (let i = 1; i < shot.path.length; i++) {
    const a = shot.path[i - 1], b = shot.path[i], dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
    const along = length ? Math.max(0, Math.min(1, ((ring.x - a.x) * dx + (ring.y - a.y) * dy) / length)) : 0;
    if (Math.hypot(a.x + dx * along - ring.x, a.y + dy * along - ring.y) <= RING_RADIUS) return b;
  }
  return null;
}
function fireShot(round, room, aim) {
  if (!validAim(aim) || round.outcome !== "playing") return null;
  const shot = simulateShot(round.board, aim, bumpersAt(room, round.shots)), ring = ringPass(shot, ringAt(room, round.shots));
  const paid = ring ? { ...round, score: round.score + RING_BONUS } : round;
  const banked = shot.collisions.some((hit) => hit.target === "bumper");
  const turn = shot.column === null ? null : takeShot(paid, shot.column, room, banked);
  const state = turn?.state ?? missShot(paid, room);
  return state ? { shot, turn, state, ring } : null;
}

// src/daily-table.ts
var DAILY = [{ "seed": 3, "par": 10, "gold": 1270 }, { "seed": 10, "par": 6, "gold": 770 }, { "seed": 12, "par": 8, "gold": 1170 }, { "seed": 15, "par": 6, "gold": 1150 }, { "seed": 16, "par": 8, "gold": 800 }, { "seed": 17, "par": 5, "gold": 1300 }, { "seed": 21, "par": 10, "gold": 1170 }, { "seed": 25, "par": 7, "gold": 600 }, { "seed": 40, "par": 9, "gold": 980 }, { "seed": 43, "par": 8, "gold": 1190 }, { "seed": 61, "par": 6, "gold": 1330 }, { "seed": 67, "par": 7, "gold": 1690 }, { "seed": 68, "par": 9, "gold": 760 }, { "seed": 71, "par": 6, "gold": 1150 }, { "seed": 75, "par": 9, "gold": 860 }, { "seed": 84, "par": 10, "gold": 870 }, { "seed": 101, "par": 6, "gold": 600 }, { "seed": 112, "par": 10, "gold": 780 }, { "seed": 119, "par": 4, "gold": 1050 }, { "seed": 126, "par": 9, "gold": 780 }, { "seed": 129, "par": 7, "gold": 1180 }, { "seed": 135, "par": 9, "gold": 1100 }, { "seed": 140, "par": 9, "gold": 1340 }, { "seed": 141, "par": 10, "gold": 1100 }, { "seed": 154, "par": 9, "gold": 910 }, { "seed": 157, "par": 6, "gold": 650 }, { "seed": 179, "par": 10, "gold": 1010 }, { "seed": 192, "par": 10, "gold": 970 }, { "seed": 214, "par": 6, "gold": 970 }, { "seed": 215, "par": 9, "gold": 1140 }, { "seed": 219, "par": 7, "gold": 900 }, { "seed": 226, "par": 5, "gold": 1070 }, { "seed": 251, "par": 8, "gold": 1090 }, { "seed": 257, "par": 7, "gold": 620 }, { "seed": 262, "par": 7, "gold": 1050 }, { "seed": 288, "par": 8, "gold": 800 }, { "seed": 289, "par": 9, "gold": 1040 }, { "seed": 292, "par": 7, "gold": 730 }, { "seed": 305, "par": 8, "gold": 820 }, { "seed": 312, "par": 10, "gold": 760 }, { "seed": 314, "par": 9, "gold": 630 }, { "seed": 320, "par": 7, "gold": 800 }, { "seed": 332, "par": 9, "gold": 1100 }, { "seed": 337, "par": 5, "gold": 1240 }, { "seed": 350, "par": 5, "gold": 1290 }, { "seed": 359, "par": 9, "gold": 1090 }, { "seed": 363, "par": 9, "gold": 1160 }, { "seed": 369, "par": 9, "gold": 1400 }, { "seed": 380, "par": 9, "gold": 950 }, { "seed": 385, "par": 9, "gold": 1160 }, { "seed": 398, "par": 9, "gold": 1100 }, { "seed": 404, "par": 7, "gold": 810 }, { "seed": 405, "par": 8, "gold": 730 }, { "seed": 410, "par": 5, "gold": 780 }, { "seed": 416, "par": 10, "gold": 760 }, { "seed": 417, "par": 6, "gold": 1220 }, { "seed": 419, "par": 10, "gold": 800 }, { "seed": 428, "par": 10, "gold": 770 }, { "seed": 429, "par": 5, "gold": 900 }, { "seed": 430, "par": 8, "gold": 1060 }, { "seed": 431, "par": 7, "gold": 630 }, { "seed": 434, "par": 9, "gold": 1240 }, { "seed": 460, "par": 6, "gold": 1050 }, { "seed": 461, "par": 8, "gold": 600 }, { "seed": 463, "par": 8, "gold": 900 }, { "seed": 479, "par": 7, "gold": 800 }, { "seed": 487, "par": 10, "gold": 690 }, { "seed": 495, "par": 10, "gold": 740 }, { "seed": 497, "par": 8, "gold": 750 }, { "seed": 502, "par": 9, "gold": 700 }, { "seed": 506, "par": 10, "gold": 1050 }, { "seed": 513, "par": 5, "gold": 1340 }, { "seed": 514, "par": 8, "gold": 730 }, { "seed": 519, "par": 8, "gold": 1240 }, { "seed": 521, "par": 9, "gold": 710 }, { "seed": 528, "par": 10, "gold": 960 }, { "seed": 532, "par": 7, "gold": 1540 }, { "seed": 535, "par": 5, "gold": 1600 }, { "seed": 536, "par": 9, "gold": 530 }, { "seed": 562, "par": 6, "gold": 640 }, { "seed": 574, "par": 10, "gold": 1e3 }, { "seed": 575, "par": 9, "gold": 760 }, { "seed": 582, "par": 9, "gold": 1130 }, { "seed": 584, "par": 6, "gold": 700 }, { "seed": 586, "par": 10, "gold": 780 }, { "seed": 589, "par": 9, "gold": 1110 }, { "seed": 594, "par": 7, "gold": 960 }, { "seed": 612, "par": 7, "gold": 730 }, { "seed": 613, "par": 10, "gold": 1020 }, { "seed": 619, "par": 10, "gold": 770 }];

// src/daily.ts
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function fill(next, heights) {
  const board = Array.from({ length: WIDTH }, () => []);
  for (let row = 0; row < HEIGHT; row++) for (let c = 0; c < WIDTH; c++) {
    if (heights[c] <= row) continue;
    const first = Math.floor(next() * 4);
    for (let turn = 0; turn < 4; turn++) {
      board[c][row] = COLORS[(first + turn) % 4];
      if (!findMatches(board).length) break;
    }
  }
  return toRows(board);
}
var colors = (next, length) => Array.from({ length }, () => COLORS[Math.floor(next() * 4)]).join("");
var DAILY_SHOTS = 14;
var ENDLESS_SHOTS = 300;
var SHAPES = [
  [".bbb...", ".aaabcd", "cdbcdbc", "dbcdbcd", "bcdbcdc"],
  [".bbb...", ".aaabcd", "cdbcdbc", "dbcdbcd", "bcdbcda"],
  ["..dd...", ".caabcd", "cdbcdbc", "dbcdbcd", "bcdbcdc"],
  [".b.....", ".bca...", ".aacbcd", "cdbcdbc", "dbcdbcd", "bcdbcdc"]
];
function shuffled(next, items) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(next() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}
function seededRoom(seed) {
  const next = seeded(seed), paint = shuffled(next, COLORS), mirror = next() < 0.5;
  const rows = SHAPES[Math.floor(next() * SHAPES.length)].map((row) => [...row].map((ch) => ch === "." ? ch : paint["abcd".indexOf(ch)]).join("")).map((row) => mirror ? [...row].reverse().join("") : row);
  const board = fromRows([...Array(HEIGHT - rows.length).fill("......."), ...rows]);
  for (let extra = Math.floor(next() * 3); extra > 0; extra--) {
    const c = Math.floor(next() * WIDTH), first = Math.floor(next() * 4);
    if (board[c].length > 5) continue;
    for (let turn = 0; turn < 4; turn++) {
      board[c].push(COLORS[(first + turn) % 4]);
      if (!findMatches(board).length) break;
      board[c].pop();
    }
  }
  const rest = [...shuffled(next, [...COLORS, ...COLORS, ...COLORS]), ...colors(next, DAILY_SHOTS - 12)], lead = rest.indexOf(paint[0]);
  [rest[0], rest[lead]] = [rest[lead], rest[0]];
  const leftovers = Array.from({ length: WIDTH }, () => colors(next, 6)), goal = 5 + Math.floor(next() * 2), skip = next() < 0.35 ? Math.floor(next() * 4) : -1, goals = {};
  for (const [k, c] of COLORS.entries()) if (k !== skip) goals[c] = goal;
  return { board: toRows(board), queue: rest.join(""), leftovers, goals, shots: DAILY_SHOTS, ...LAYOUTS[Math.floor(next() * LAYOUTS.length)] };
}
var DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
function dayNumber(date) {
  const m = DAY.exec(date);
  if (!m) return null;
  const time = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])), back = new Date(time);
  return back.getUTCFullYear() === Number(m[1]) && back.getUTCMonth() === Number(m[2]) - 1 && back.getUTCDate() === Number(m[3]) ? Math.round(time / 864e5) : null;
}
var dailyDate = (id) => id.startsWith("daily-") ? id.slice(6) : null;
function dailyRoom(date) {
  const day = dayNumber(date);
  if (day === null || !DAILY.length) return void 0;
  const entry = DAILY[day % DAILY.length], base = seededRoom(entry.seed);
  return { ...base, id: `daily-${date}`, name: "The Daily Room", stars: { shotsLeft: Math.max(1, base.shots - entry.par - 2), score: entry.gold } };
}
function endlessRoom(seed) {
  const next = seeded(seed);
  return { id: "endless", name: "The Endless Room", board: fill(next, Array(WIDTH).fill(4)), queue: "", leftovers: [], goals: {}, shots: ENDLESS_SHOTS, ...LAYOUTS[1], stars: { shotsLeft: 0, score: Number.MAX_SAFE_INTEGER }, endless: { seed } };
}
var validSeed = (seed) => Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31;
function roomById(id) {
  if (typeof id !== "string") return void 0;
  const date = dailyDate(id);
  return date ? dailyRoom(date) : ROOMS.find((room) => room.id === id);
}

// src/replay.ts
function recordRoom(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value, endless = data.roomId === "endless";
  if (Object.keys(data).sort().join(",") !== (endless ? "assisted,roomId,rulesVersion,seed,shots" : "assisted,roomId,rulesVersion,shots")) return null;
  const room = endless ? validSeed(data.seed) ? endlessRoom(data.seed) : void 0 : roomById(data.roomId);
  if (!room || data.rulesVersion !== RULES_VERSION || data.assisted !== false || !Array.isArray(data.shots) || !data.shots.length || data.shots.length > room.shots || !data.shots.every(validAim)) return null;
  return room;
}
function replayWin(value) {
  const room = recordRoom(value);
  if (!room) return null;
  const data = value;
  let state = newRound(room);
  for (const aim of data.shots) {
    const fired = fireShot(state, room, aim);
    if (!fired) return null;
    state = fired.state;
  }
  if (room.endless ? state.outcome === "playing" : state.outcome !== "won") return null;
  return { room, state, record: { roomId: room.id, rulesVersion: RULES_VERSION, assisted: false, shots: data.shots.map((a) => ({ power: a.power })), ...room.endless ? { seed: room.endless.seed } : {} } };
}

// src/server.ts
function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
function displayName(headers) {
  let name = headers.get("oai-authenticated-user-full-name") ?? "";
  if (headers.get("oai-authenticated-user-full-name-encoding") === "percent-encoded-utf-8") {
    try {
      name = decodeURIComponent(name);
    } catch {
      name = "";
    }
  }
  const parts = name.normalize("NFC").trim().split(/\s+/).filter(Boolean);
  if (!parts.length || parts.some((p) => !/^\p{L}[\p{L}\p{M}'’.-]*$/u.test(p)) || name.length > 160) return "Signed-in player";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${Array.from(parts.at(-1))[0]}.`;
}
function emailKey(headers) {
  const email = headers.get("oai-authenticated-user-email")?.trim();
  return email && email.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}
async function boundedJson(request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw Error("Invalid record");
  const reader = request.body?.getReader();
  if (!reader) throw Error("Invalid record");
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 16384) {
      await reader.cancel();
      throw Error("Invalid record");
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
var server_default = { async fetch(request, env) {
  const url = new URL(request.url), path = url.pathname, email = emailKey(request.headers);
  if (!path.startsWith("/api/")) return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Assets unavailable", { status: 503 });
  if (path === "/api/session" && request.method === "GET") return json({ signedIn: Boolean(email), displayName: email ? displayName(request.headers) : null, rulesVersion: RULES_VERSION });
  if (!["/api/leaderboard", "/api/score", "/api/my-score"].includes(path)) return json({ error: "Not found" }, 404);
  if (path === "/api/leaderboard" && request.method !== "GET" || path === "/api/score" && request.method !== "POST" || path === "/api/my-score" && request.method !== "DELETE") return json({ error: "Method not allowed" }, 405);
  if (request.method !== "GET") {
    if (!email) return json({ error: "Sign in with ChatGPT to save or remove a score." }, 401);
    if (request.headers.get("origin") !== url.origin || request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Same-origin request required." }, 403);
  }
  if (!env.DB) return json({ error: "Leaderboard unavailable. You can still play." }, 503);
  try {
    if (path === "/api/my-score") {
      await removeScores(env.DB, email);
      return json({ removed: true });
    }
    if (path === "/api/leaderboard") {
      const id = url.searchParams.get("room"), known = id === "endless" ? id : roomById(id)?.id;
      if (!known || url.searchParams.get("version") !== RULES_VERSION) return json({ error: "Unknown room or rules version." }, 400);
      return json(await readBoard(env.DB, known, RULES_VERSION, email));
    }
    let payload;
    try {
      payload = await boundedJson(request);
    } catch {
      return json({ error: "Invalid shot record." }, 400);
    }
    const verified = replayWin(payload);
    if (!verified) return json({ error: "Only a complete, unassisted run under the current rules can be ranked." }, 422);
    const { room, state, record } = verified, date = dailyDate(room.id);
    if (date && Math.abs(dayNumber(date) - Math.floor(Date.now() / 864e5)) > 1) return json({ error: "That daily room has closed." }, 422);
    const newBest = await saveBest(env.DB, email, displayName(request.headers), record, state.score, room.endless ? state.shots : room.shots - state.shots);
    return json({ newBest, ...await readBoard(env.DB, room.id, RULES_VERSION, email) });
  } catch {
    console.error("Dotfall leaderboard storage operation failed");
    return json({ error: "Leaderboard unavailable. Please try again." }, 503);
  }
} };
export {
  server_default as default,
  displayName
};
