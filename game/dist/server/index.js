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
  const result2 = await db.prepare(`INSERT INTO room_scores (email,room_id,rules_version,display_name,score,shots_left,achieved_at,shot_record)
 VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(email,room_id,rules_version) DO UPDATE SET
 display_name=excluded.display_name,score=excluded.score,shots_left=excluded.shots_left,achieved_at=excluded.achieved_at,shot_record=excluded.shot_record
 WHERE excluded.score>room_scores.score OR (excluded.score=room_scores.score AND excluded.shots_left>room_scores.shots_left)
 RETURNING score`).bind(email, record.roomId, record.rulesVersion, name, score, shotsLeft, Date.now(), JSON.stringify(record.seed === void 0 ? record.shots : { seed: record.seed, shots: record.shots })).all();
  return result2.results.length > 0;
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
function earnedStars(room, round) {
  if (round.outcome !== "won") return 0;
  return round.score >= room.stars.score ? 3 : room.shots - round.shots >= room.stars.shotsLeft ? 2 : 1;
}

// src/gameplay.ts
var RULES_VERSION = "5-timed";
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
  if (data.clockId !== void 0 && !/^[a-f0-9-]{36}$/.test(data.clockId)) return null;
  const keys2 = Object.keys(data).filter((k) => k !== "clockId").sort().join(",");
  if (keys2 !== (endless ? "assisted,roomId,rulesVersion,seed,shots" : "assisted,roomId,rulesVersion,shots")) return null;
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
  return { room, state, record: { roomId: room.id, rulesVersion: RULES_VERSION, assisted: false, shots: data.shots.map((a) => ({ power: a.power })), ...data.clockId ? { clockId: data.clockId } : {}, ...room.endless ? { seed: room.endless.seed } : {} } };
}

// src/progress.ts
var PROGRESS_KEY = "dotfall.rooms.v1";
var emptyProgress = () => ({ stars: {}, best: {}, daily: {}, streak: { last: "", count: 0, best: 0 }, endless: 0, wear: { hat: "none", cabinet: "lavender" } });
var whole = (value, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= 0 && value <= max ? value : 0;
function readProgress(storage) {
  const result2 = emptyProgress();
  try {
    const data = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "{}");
    for (const room of ROOMS) {
      const star = data?.stars?.[room.id], best = data?.best?.[room.id];
      if (Number.isInteger(star) && star >= 1 && star <= 3) result2.stars[room.id] = star;
      if (Number.isSafeInteger(best) && best >= 0) result2.best[room.id] = best;
    }
    for (const [date, star] of Object.entries(data?.daily ?? {}).slice(-400)) if (dayNumber(date) !== null && whole(star, 3)) result2.daily[date] = star;
    if (dayNumber(String(data?.streak?.last)) !== null) result2.streak = { last: data.streak.last, count: whole(data.streak.count), best: whole(data.streak.best) };
    result2.endless = whole(data?.endless);
    if (typeof data?.wear?.hat === "string") result2.wear.hat = data.wear.hat;
    if (typeof data?.wear?.cabinet === "string") result2.wear.cabinet = data.wear.cabinet;
  } catch {
  }
  return result2;
}
function store(storage, progress) {
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}
function saveWin(storage, progress, room, round, timed = true) {
  const date = dailyDate(room.id);
  if (room.endless) {
    if (round.outcome === "playing") return true;
    progress.endless = Math.max(progress.endless, round.score);
  } else if (round.outcome !== "won") return true;
  else if (date) {
    if (!progress.daily[date]) {
      const day = dayNumber(date), last = dayNumber(progress.streak.last), next = last !== null && day - last === 1 ? progress.streak.count + 1 : 1;
      if (last === null || day > last) progress.streak = { last: date, count: next, best: Math.max(progress.streak.best, next) };
    }
    progress.daily[date] = Math.max(progress.daily[date] ?? 0, Math.min(earnedStars(room, round), timed ? 3 : 2));
  } else {
    progress.stars[room.id] = Math.max(progress.stars[room.id] ?? 0, Math.min(earnedStars(room, round), timed ? 3 : 2));
    progress.best[room.id] = Math.max(progress.best[room.id] ?? 0, round.score);
  }
  return store(storage, progress);
}

// src/account.ts
function cleanProgress(value) {
  const p = readProgress({ getItem: () => JSON.stringify(value) }), today = Math.floor(Date.now() / 864e5);
  for (const [id, score] of Object.entries(p.best)) p.best[id] = Math.min(score, 1e6);
  for (const date of Object.keys(p.daily)) {
    const day = dayNumber(date);
    if (day > today + 1 || day < today - 400) delete p.daily[date];
  }
  p.endless = Math.min(p.endless, 1e6);
  const dates = Object.keys(p.daily).filter((d) => p.daily[d] > 0).sort();
  let count = 0, best = 0, last = "";
  for (const date of dates) {
    count = last && dayNumber(date) - dayNumber(last) === 1 ? count + 1 : 1;
    best = Math.max(best, count);
    last = date;
  }
  p.streak = { last, count, best };
  if (!["none", "party", "top", "crown", "halo"].includes(p.wear.hat)) p.wear.hat = "none";
  if (!["lavender", "mint", "sunset", "midnight"].includes(p.wear.cabinet)) p.wear.cabinet = "lavender";
  return p;
}
function mergeProgress(base, incoming) {
  const out = emptyProgress();
  for (const field of ["stars", "best", "daily"]) for (const key of /* @__PURE__ */ new Set([...Object.keys(base[field]), ...Object.keys(incoming[field])])) out[field][key] = Math.max(base[field][key] ?? 0, incoming[field][key] ?? 0);
  out.endless = Math.max(base.endless, incoming.endless);
  out.wear = { ...incoming.wear };
  return cleanProgress(out);
}

// src/account-server.ts
async function accountKey(email) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email)))).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function readProfile(db, email) {
  const row = await db.prepare("SELECT data FROM player_saves WHERE email=?").bind(email).first();
  const history = await db.prepare("SELECT room_id AS roomId,rules_version AS rulesVersion,score,stars,shots,ended_at AS endedAt,elapsed_ms AS elapsedMs,ranked FROM player_history WHERE email=? ORDER BY ended_at DESC,rowid DESC LIMIT 50").bind(email).all();
  return { progress: row ? cleanProgress(JSON.parse(row.data)) : emptyProgress(), history: history.results.map((h) => ({ ...h, ranked: Boolean(h.ranked) })) };
}
async function saveProfile(db, email, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("Invalid cloud save.");
  const incoming = cleanProgress(input);
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await db.prepare("SELECT data,revision FROM player_saves WHERE email=?").bind(email).first();
    const data = JSON.stringify(mergeProgress(row ? cleanProgress(JSON.parse(row.data)) : emptyProgress(), incoming));
    const result2 = row ? await db.prepare("UPDATE player_saves SET data=?,revision=revision+1 WHERE email=? AND revision=?").bind(data, email, row.revision).run() : await db.prepare("INSERT INTO player_saves (email,data,revision) VALUES (?,?,1) ON CONFLICT(email) DO NOTHING").bind(email, data).run();
    if (result2.meta?.changes === 1) return readProfile(db, email);
  }
  throw Error("Cloud save changed on another device. Please retry.");
}
async function saveHistory(db, email, room, state, record, elapsed, ranked) {
  const id = await accountKey(JSON.stringify(record)), stars = room.endless ? 0 : Math.min(earnedStars(room, state), ranked ? 3 : 2);
  await db.prepare("INSERT INTO player_history (email,run_id,room_id,rules_version,score,stars,shots,ended_at,elapsed_ms,ranked) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(email,run_id) DO NOTHING").bind(email, id, room.id, record.rulesVersion, state.score, stars, state.shots, Date.now(), elapsed ?? -1, Number(ranked)).run();
  const p = (await readProfile(db, email)).progress;
  saveWin({ setItem() {
  } }, p, room, state, ranked);
  await saveProfile(db, email, p);
}

// src/timer.ts
function timeTarget(room) {
  if (room.endless) return null;
  const date = dailyDate(room.id);
  if (date) {
    const day = dayNumber(date);
    return day === null ? null : DAILY[day % DAILY.length].par * 1e4;
  }
  const index = ROOMS.findIndex((r) => r.id === room.id);
  return index < 2 ? 12e4 : index < 4 ? 1e5 : 8e4;
}
var withinTime = (room, elapsed) => timeTarget(room) === null || elapsed <= timeTarget(room);

// src/clock-server.ts
var result = (row) => ({ id: row.id, elapsedMs: row.elapsed_ms, valid: Boolean(row.valid), finished: Boolean(row.finished) });
async function updateClock(db, email, input) {
  const d = input;
  if (!d || typeof d !== "object" || Array.isArray(d) || typeof d.id !== "string" || !/^[a-f0-9-]{36}$/.test(d.id)) throw Error("Invalid clock request.");
  const now = Date.now();
  if (d.action === "start") {
    if (Object.keys(d).sort().join(",") !== "action,id,roomId") throw Error("Invalid clock request.");
    const room2 = roomById(d.roomId);
    if (!room2 || timeTarget(room2) === null) throw Error("Unknown timed room.");
    await db.batch([db.prepare("DELETE FROM play_clocks WHERE created_at<?").bind(now - 36e5), db.prepare("INSERT INTO play_clocks (id,email,room_id,rules_version,shots,elapsed_ms,active_at,paused_at,resume_by,created_at,valid,finished) VALUES (?,?,?,?,?,0,?,0,0,?,1,0) ON CONFLICT(id) DO NOTHING").bind(d.id, email ?? "", room2.id, RULES_VERSION, "[]", now, now)]);
  }
  const row = await db.prepare("SELECT * FROM play_clocks WHERE id=?").bind(d.id).first();
  if (!row || row.rules_version !== RULES_VERSION || now - row.created_at > 36e5 || row.email && row.email !== email) throw Error("Clock unavailable. Start another round.");
  if (d.action === "start") {
    if (d.roomId !== row.room_id) throw Error("Clock belongs to another room.");
    return result(row);
  }
  const room = roomById(row.room_id);
  let shots = JSON.parse(row.shots);
  if (d.action === "pause") {
    if (Object.keys(d).sort().join(",") !== "action,id,power,sequence" || !validAim({ power: d.power }) || !Number.isInteger(d.sequence)) throw Error("Invalid clock request.");
    if (d.sequence === shots.length && shots.at(-1)?.power === d.power && row.paused_at) return result(row);
    if (!row.active_at || row.finished || d.sequence !== shots.length + 1) throw Error("Clock sequence changed. Retry the round.");
    let state = newRound(room);
    for (const shot of shots) {
      const fired2 = fireShot(state, room, shot);
      if (!fired2) throw Error("Invalid shot sequence.");
      state = fired2.state;
    }
    const fired = fireShot(state, room, { power: d.power });
    if (!fired) throw Error("Invalid shot sequence.");
    const animation = Math.max(380, fired.shot.impact.t * 650) + (fired.turn?.frames.reduce((sum, f) => sum + (f.kind === "placed" ? 130 : f.kind === "clear" ? 900 : f.kind === "gravity" ? 220 : 260), 0) ?? 450);
    shots = [...shots, { power: d.power }];
    const elapsed = row.elapsed_ms + Math.max(0, now - row.active_at);
    const changed = await db.prepare("UPDATE play_clocks SET shots=?,elapsed_ms=?,active_at=0,paused_at=?,resume_by=?,finished=? WHERE id=? AND shots=? AND active_at=?").bind(JSON.stringify(shots), elapsed, now, now + animation + 1e4, Number(fired.state.outcome !== "playing"), row.id, row.shots, row.active_at).run();
    if (changed.meta?.changes !== 1) throw Error("Clock sequence changed. Retry.");
    return result({ ...row, shots: JSON.stringify(shots), elapsed_ms: elapsed, active_at: 0, paused_at: now, finished: Number(fired.state.outcome !== "playing") });
  }
  if (d.action === "resume") {
    if (Object.keys(d).sort().join(",") !== "action,id,sequence" || d.sequence !== shots.length || row.finished) throw Error("Invalid clock request.");
    if (row.active_at) return result(row);
    const valid = row.valid && now <= row.resume_by ? 1 : 0;
    await db.prepare("UPDATE play_clocks SET active_at=?,paused_at=0,valid=? WHERE id=? AND shots=? AND active_at=0").bind(now, valid, row.id, row.shots).run();
    return result({ ...row, active_at: now, valid });
  }
  throw Error("Unknown clock action.");
}
async function verifiedTime(db, email, record) {
  if (!record.clockId) return null;
  const row = await db.prepare("SELECT * FROM play_clocks WHERE id=?").bind(record.clockId).first();
  if (!row || !row.valid || !row.finished || row.active_at || Date.now() - row.created_at > 36e5 || row.room_id !== record.roomId || row.rules_version !== record.rulesVersion || row.shots !== JSON.stringify(record.shots) || row.email && row.email !== email) return null;
  if (!row.email) {
    await db.prepare("UPDATE play_clocks SET email=? WHERE id=? AND email='' ").bind(email, row.id).run();
    const owner = await db.prepare("SELECT email FROM play_clocks WHERE id=?").bind(row.id).first();
    if (owner?.email !== email) return null;
  }
  return row.elapsed_ms;
}

// src/activity-server.ts
var RECEIPT_MS = 7 * 864e5;
var keys = (d) => Object.keys(d).sort().join(",");
async function readActivity(db, roomId) {
  const row = await db.prepare("SELECT starts,completions,tracking_since FROM round_activity WHERE room_id=? AND rules_version=?").bind(roomId, RULES_VERSION).first();
  return { roomId, rulesVersion: RULES_VERSION, starts: row?.starts ?? 0, completions: row?.completions ?? 0, trackingSince: row?.tracking_since ?? null };
}
async function recordActivity(db, input) {
  const d = input, now = Date.now();
  if (!d || typeof d !== "object" || Array.isArray(d) || typeof d.id !== "string" || !/^\d{13}\.[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(d.id)) throw Error("Invalid round activity.");
  const issued = Number(d.id.slice(0, 13));
  if (issued > now + 3e5 || issued < now - RECEIPT_MS) throw Error("Round activity expired.");
  const idHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(d.id))), (b) => b.toString(16).padStart(2, "0")).join("");
  if (d.action === "start") {
    const endless = d.roomId === "endless";
    if (keys(d) !== (endless ? "action,firstShot,id,roomId,rulesVersion,seed" : "action,firstShot,id,roomId,rulesVersion") || d.rulesVersion !== RULES_VERSION || !validAim(d.firstShot)) throw Error("Invalid round activity.");
    const room = endless ? validSeed(d.seed) ? endlessRoom(d.seed) : null : roomById(d.roomId);
    if (!room || !fireShot(newRound(room), room, d.firstShot)) throw Error("Invalid first shot.");
    const seed = room.endless?.seed ?? -1, power = d.firstShot.power;
    await db.batch([
      db.prepare("DELETE FROM round_receipts WHERE expires_at<?").bind(now),
      db.prepare("INSERT INTO round_receipts (id_hash,room_id,rules_version,seed,first_power,completed,expires_at) VALUES (?,?,?,?,?,0,?) ON CONFLICT(id_hash) DO NOTHING").bind(idHash, room.id, RULES_VERSION, seed, power, issued + RECEIPT_MS),
      db.prepare("INSERT INTO round_activity (room_id,rules_version,starts,completions,tracking_since) SELECT ?,?,1,0,? WHERE changes()=1 ON CONFLICT(room_id,rules_version) DO UPDATE SET starts=round_activity.starts+1").bind(room.id, RULES_VERSION, now)
    ]);
    const row = await db.prepare("SELECT * FROM round_receipts WHERE id_hash=?").bind(idHash).first();
    if (!row || row.room_id !== room.id || row.rules_version !== RULES_VERSION || row.seed !== seed || row.first_power !== power) throw Error("Round activity does not match.");
  } else if (d.action === "complete") {
    if (keys(d) !== "action,id,shots") throw Error("Invalid round activity.");
    const row = await db.prepare("SELECT * FROM round_receipts WHERE id_hash=?").bind(idHash).first();
    if (!row || row.rules_version !== RULES_VERSION) throw Error("Start this round before completing it.");
    const room = row.room_id === "endless" ? endlessRoom(row.seed) : roomById(row.room_id);
    if (!room || !Array.isArray(d.shots) || !d.shots.length || d.shots.length > room.shots || !d.shots.every(validAim) || d.shots[0].power !== row.first_power) throw Error("Invalid round shots.");
    let state = newRound(room);
    for (const aim of d.shots) {
      const shot = fireShot(state, room, aim);
      if (!shot) throw Error("Invalid round shots.");
      state = shot.state;
    }
    if (state.outcome === "playing") throw Error("This round is unfinished.");
    await db.batch([
      db.prepare("UPDATE round_receipts SET completed=1 WHERE id_hash=? AND completed=0").bind(idHash),
      db.prepare("UPDATE round_activity SET completions=completions+1 WHERE room_id=? AND rules_version=? AND changes()=1").bind(row.room_id, RULES_VERSION)
    ]);
  } else throw Error("Unknown round activity action.");
  return { recorded: true };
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
  if (path === "/api/session" && request.method === "GET") return json({ signedIn: Boolean(email), displayName: email ? displayName(request.headers) : null, rulesVersion: RULES_VERSION, ...email ? { accountKey: await accountKey(email) } : {} });
  if (!["/api/leaderboard", "/api/score", "/api/my-score", "/api/profile", "/api/clock", "/api/activity"].includes(path)) return json({ error: "Not found" }, 404);
  if (path === "/api/activity" && !["GET", "POST"].includes(request.method)) return json({ error: "Method not allowed" }, 405);
  if (path === "/api/profile" && !email) return json({ error: "Sign in with ChatGPT for cloud saves and history." }, 401);
  if (path === "/api/clock" && request.method !== "POST" || path === "/api/profile" && !["GET", "PUT"].includes(request.method) || path === "/api/leaderboard" && request.method !== "GET" || path === "/api/score" && request.method !== "POST" || path === "/api/my-score" && request.method !== "DELETE") return json({ error: "Method not allowed" }, 405);
  if (request.method !== "GET") {
    if (!email && path !== "/api/clock" && path !== "/api/activity") return json({ error: "Sign in with ChatGPT to save or remove a score." }, 401);
    if (request.headers.get("origin") !== url.origin || request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Same-origin request required." }, 403);
  }
  if (!env.DB) return json({ error: "Leaderboard unavailable. You can still play." }, 503);
  try {
    if (path === "/api/activity") {
      if (request.method === "GET") {
        const id = url.searchParams.get("room"), known = id === "endless" ? id : roomById(id)?.id;
        if (!known || url.searchParams.get("version") !== RULES_VERSION) return json({ error: "Unknown room or rules version." }, 400);
        return json(await readActivity(env.DB, known));
      }
      let data;
      try {
        data = await boundedJson(request);
      } catch {
        return json({ error: "Invalid request." }, 400);
      }
      try {
        return json(await recordActivity(env.DB, data));
      } catch (e) {
        return json({ error: e instanceof Error ? e.message : "Activity unavailable." }, 400);
      }
    }
    if (path === "/api/profile" && request.method === "GET") return json(await readProfile(env.DB, email));
    if (path === "/api/profile" || path === "/api/clock") {
      let data;
      try {
        data = await boundedJson(request);
      } catch {
        return json({ error: "Invalid request." }, 400);
      }
      try {
        return json(path === "/api/clock" ? await updateClock(env.DB, email, data) : await saveProfile(env.DB, email, data));
      } catch (e) {
        return json({ error: e instanceof Error ? e.message : "Save unavailable." }, 400);
      }
    }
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
    const elapsed = await verifiedTime(env.DB, email, record), ranked = timeTarget(room) === null || elapsed !== null && withinTime(room, elapsed);
    await saveHistory(env.DB, email, room, state, record, elapsed, ranked);
    const newBest = ranked && await saveBest(env.DB, email, displayName(request.headers), record, state.score, room.endless ? state.shots : room.shots - state.shots);
    return json({ newBest, ranked, profile: await readProfile(env.DB, email), ...await readBoard(env.DB, room.id, RULES_VERSION, email) });
  } catch {
    console.error("Dotfall leaderboard storage operation failed");
    return json({ error: "Leaderboard unavailable. Please try again." }, 503);
  }
} };
export {
  server_default as default,
  displayName
};
