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
 RETURNING score`).bind(email, record.roomId, record.rulesVersion, name, score, shotsLeft, Date.now(), JSON.stringify(record.shots)).all();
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
function fromRows(rows) {
  return Array.from({ length: WIDTH }, (_, c) => rows.slice().reverse().flatMap((row) => row[c] === "." ? [] : [row[c]]));
}
function newRound(rules = CLASSIC_RULES) {
  return { board: fromRows(rules.board), cursors: Array(WIDTH).fill(0), shots: 0, score: 0, collected: { R: 0, B: 0, G: 0, Y: 0 }, outcome: "playing" };
}
function findMatches(board) {
  const found = /* @__PURE__ */ new Map();
  for (let c = 0; c < WIDTH; c++) for (let r = 0; r < board[c].length; r++) {
    const color = board[c][r];
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      if (board[c - dc]?.[r - dr] === color) continue;
      const line = [];
      for (let x = c, y = r; x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && board[x]?.[y] === color; x += dc, y += dr) line.push({ column: x, row: y });
      if (line.length >= 4) for (const cell of line) found.set(`${cell.column}:${cell.row}`, cell);
    }
  }
  return [...found.values()];
}
function removeAndFall(board, cells) {
  const removal = new Set(cells.map((cell) => `${cell.column}:${cell.row}`));
  return board.map((column, c) => column.filter((_, r) => !removal.has(`${c}:${r}`)));
}
function refill(board, cursors, leftovers = RESERVES) {
  const added = [];
  for (let c = 0; c < WIDTH; c++) while (board[c].length < 4 && cursors[c] < leftovers[c].length) {
    added.push({ column: c, row: board[c].length });
    board[c].push(leftovers[c][cursors[c]++]);
  }
  return added;
}
function outcome(state, rules = CLASSIC_RULES) {
  if (COLORS.every((c) => state.collected[c] >= (rules.goals[c] ?? 0))) return "won";
  return state.shots >= rules.shots || state.board.every((c) => c.length >= HEIGHT) ? "lost" : "playing";
}
function takeShot(original, column, rules = CLASSIC_RULES, bumperHit = false) {
  if (original.outcome !== "playing" || original.shots >= rules.shots || !Number.isInteger(column) || column < 0 || column >= WIDTH || original.board[column].length >= HEIGHT) return null;
  const state = { ...original, board: cloneBoard(original.board), cursors: [...original.cursors], collected: { ...original.collected } };
  const color = rules.queue[state.shots++];
  const frames = [];
  let wave = bumperHit ? 1 : 0;
  const frame = (kind, cells = []) => frames.push({ kind, board: cloneBoard(state.board), cells: cells.map((c) => ({ ...c })), wave, score: state.score, collected: { ...state.collected } });
  state.board[column].push(color);
  frame("placed", [{ column, row: state.board[column].length - 1 }]);
  while (true) {
    const matches = findMatches(state.board);
    if (matches.length) {
      wave++;
      for (const { column: c, row: r } of matches) state.collected[state.board[c][r]]++;
      state.score += matches.length * 10 * wave;
      frame("clear", matches);
      state.board = removeAndFall(state.board, matches);
      frame("gravity");
      continue;
    }
    const added = refill(state.board, state.cursors, rules.leftovers);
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
var ORIGIN = { x: 0.65, y: -1.1 };
var BUMPERS = [{ x: 3.2, y: -0.6, r: 0.34 }, { x: 5.35, y: -1.45, r: 0.32 }];
function velocity(aim) {
  const speed = 2.2 + Math.max(0, Math.min(100, aim.power)) * 0.047, radians = aim.angle * Math.PI / 180;
  return { x: Math.cos(radians) * speed, y: -Math.sin(radians) * speed };
}
function simulateShot(board, aim, bumpers = BUMPERS) {
  const v = velocity(aim), dt = 1 / 120, gravity = 6.8;
  let x = ORIGIN.x, y = ORIGIN.y, vx = v.x, vy = v.y;
  const path = [{ x, y, t: 0 }], collisions = [];
  let bounced = false, rebounds = 0;
  for (let step = 1; step <= 720; step++) {
    x += vx * dt;
    y += vy * dt + gravity * dt * dt * 0.5;
    vy += gravity * dt;
    if (y < -3.4) {
      y = -3.4;
      vy = Math.abs(vy) * 0.78;
      rebounds++;
      collisions.push({ x, y, t: step * dt, target: "ceiling" });
    }
    if (y >= -2.8 && y < HEIGHT) {
      if (x < 0.24 && vx < 0) {
        x = 0.24;
        vx = Math.abs(vx) * 0.85;
        rebounds++;
        collisions.push({ x, y, t: step * dt, target: "rail" });
      } else if (x > 6.76 && vx > 0) {
        x = 6.76;
        vx = -Math.abs(vx) * 0.85;
        rebounds++;
        collisions.push({ x, y, t: step * dt, target: "rail" });
      }
    }
    for (const [bumper, b] of bumpers.entries()) {
      const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy), r = b.r + 0.36;
      if (d < r && d > 1e-3) {
        const nx = dx / d, ny = dy / d, into = vx * nx + vy * ny;
        if (into < 0) {
          vx -= 1.78 * into * nx;
          vy -= 1.78 * into * ny;
          x = b.x + nx * (r + 1e-3);
          y = b.y + ny * (r + 1e-3);
          rebounds++;
          collisions.push({ x, y, t: step * dt, target: "bumper", bumper });
        }
      }
    }
    const p = { x, y, t: step * dt };
    path.push(p);
    if (vy > 0 && x >= -0.2 && x <= 7.2) {
      for (let c = 0; c < 7; c++) {
        if (!board[c].length) continue;
        const cx = c + 0.5, cy = HEIGHT - board[c].length + 0.5;
        if (Math.hypot(x - cx, y - cy) <= 0.83 && y < cy + 0.2) {
          if (board[c].length >= HEIGHT) return { column: null, path, reason: "full", impact: p, rebounds, collisions };
          if (!bounced) {
            bounced = true;
            vx *= 0.4;
            vy = -Math.abs(vy) * 0.12;
            y = cy - 0.85;
            break;
          }
          return { column: c, path, reason: "landed", impact: p, rebounds, collisions };
        }
      }
      if (y >= HEIGHT - 0.42) {
        const c = Math.floor(x);
        if (c >= 0 && c < 7 && board[c].length < HEIGHT) return { column: c, path, reason: "landed", impact: p, rebounds, collisions };
      }
    }
    if (y > HEIGHT + 1.3 || x < -5 || x > 12) return { column: null, path, reason: "missed", impact: p, rebounds, collisions };
  }
  return { column: null, path, reason: "missed", impact: path[path.length - 1], rebounds, collisions };
}

// src/gameplay.ts
var RULES_VERSION = "2-bumper-start";
function validAim(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const a = value;
  return Object.keys(a).length === 2 && Number.isFinite(a.angle) && a.angle >= -180 && a.angle <= 180 && Number.isFinite(a.power) && a.power >= 0 && a.power <= 100;
}
function fireShot(round, room, aim) {
  if (!validAim(aim) || round.outcome !== "playing") return null;
  const shot = simulateShot(round.board, aim, room.bumpers);
  const banked = shot.collisions.some((hit) => hit.target === "bumper");
  const turn = shot.column === null ? null : takeShot(round, shot.column, room, banked);
  const state = turn?.state ?? missShot(round, room);
  return state ? { shot, turn, state } : null;
}

// src/rooms.ts
var ROOMS = [
  { id: "drop", name: "The Drop Room", board: [".......", ".......", ".......", ".......", ".......", ".......", ".BBB...", ".RRR..."], queue: "RBGYRBGRYB", leftovers: ["", "", "", "", "", "", ""], goals: { R: 4, B: 4 }, shots: 10, bumpers: [], stars: { shotsLeft: 6, score: 80 } },
  { id: "bank", name: "The Bank Room", board: [".......", ".......", ".......", ".BBB...", ".RRRBGY", "GYBGYBG", "YBGYBGY", "BGYBGYR"], queue: "RYGBGYRBRYGB", leftovers: ["YRYGBY", "YYBGRY", "GRGYYG", "RGYRBY", "BBRYGR", "RYRBBR", "GGYBRR"], goals: { R: 5, B: 5, G: 5 }, shots: 12, bumpers: [{ x: 4.85, y: -1.05, r: 0.38 }], stars: { shotsLeft: 4, score: 500 } },
  { id: "rebound", name: "The Rebound Room", ...CLASSIC_RULES, bumpers: BUMPERS, stars: { shotsLeft: 6, score: 580 } },
  { id: "tight", name: "The Tight Room", board: [".......", ".......", ".....GY", ".BBB.BG", ".RRRBGY", "GYBGYBG", "YBGYBGY", "BGYBGYG"], queue: "RYGBGYRBRYGB", leftovers: ["YRYGBY", "YYBGRY", "GRGYYG", "RGYRBY", "BBRYGR", "RYRBBR", "GGYBRR"], goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 12, bumpers: BUMPERS, stars: { shotsLeft: 3, score: 600 } },
  { id: "pinball", name: "The Pinball Room", board: [".......", ".......", ".......", "...BBB.", "YGBRRR.", "GBYGBYG", "YGBYGBY", "GYGBYGB"], queue: "RYGBGYRBRYGGBY", leftovers: ["GGYBRR", "RYRBBR", "BBRYGR", "RGYRBY", "GRGYYG", "YYBGRY", "YRYGBY"], goals: { R: 6, B: 6, G: 6, Y: 6 }, shots: 14, bumpers: [...BUMPERS, { x: 1.9, y: -2.05, r: 0.3 }], stars: { shotsLeft: 4, score: 650 } }
];
function roomById(id) {
  return ROOMS.find((room) => room.id === id);
}

// src/replay.ts
function replayWin(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value, room = roomById(data.roomId);
  if (Object.keys(data).sort().join(",") !== "assisted,roomId,rulesVersion,shots" || !room || data.rulesVersion !== RULES_VERSION || data.assisted !== false || !Array.isArray(data.shots) || !data.shots.length || data.shots.length > room.shots) return null;
  let state = newRound(room);
  for (const aim of data.shots) {
    if (!validAim(aim)) return null;
    const fired = fireShot(state, room, aim);
    if (!fired) return null;
    state = fired.state;
  }
  if (state.outcome !== "won") return null;
  return { room, state, record: { roomId: room.id, rulesVersion: RULES_VERSION, assisted: false, shots: data.shots.map((a) => ({ angle: a.angle, power: a.power })) } };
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
      const room2 = roomById(url.searchParams.get("room"));
      if (!room2 || url.searchParams.get("version") !== RULES_VERSION) return json({ error: "Unknown room or rules version." }, 400);
      return json(await readBoard(env.DB, room2.id, RULES_VERSION, email));
    }
    let payload;
    try {
      payload = await boundedJson(request);
    } catch {
      return json({ error: "Invalid shot record." }, 400);
    }
    const verified = replayWin(payload);
    if (!verified) return json({ error: "Only a complete, unassisted win under the current rules can be ranked." }, 422);
    const { room, state, record } = verified;
    const newBest = await saveBest(env.DB, email, displayName(request.headers), record, state.score, room.shots - state.shots);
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
