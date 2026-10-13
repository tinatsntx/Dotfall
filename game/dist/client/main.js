import { COLORS, WIDTH, newRound, cloneBoard, colorOf, isLocked, queuedPiece, waitingPiece } from './engine.js';
import { LANE, FIELD, EXIT, compression, pullPower, pullBands } from './physics.js';
import { fireShot, ringPulls, RULES_VERSION, RING_BONUS } from './gameplay.js';
import { ROOMS, earnedStars, bumpersAt, ringAt } from './rooms.js';
import { dailyRoom, endlessRoom, localDate, dailyDate } from './daily.js';
import { readProgress, saveWin, unlocked, lifetimeStars, liveStreak, emptyProgress } from './progress.js';
import { getSession, getBoard, submitWin, deleteMyScores, rememberWin, pendingWin, forgetWin, clockRequest } from './leaderboard-client.js';
import { RoundActivity, getActivity } from './activity-client.js';
import { AccountUI } from './account-ui.js';
import { AimClock, timeTarget, withinTime, formatTime } from './timer.js';
import { dotling, wearHat, NAMES, HATS, CABINETS } from './dotling.js';
import { shareResult, resultText, drawCard } from './share.js';
import { GameAudio } from './audio.js';
import { GameHaptics } from './haptics.js';
const el = (id) => document.getElementById(id);
let progress = emptyProgress();
try {
    progress = readProgress(localStorage);
}
catch { }
let room = ROOMS[0], lastRoom = ROOMS[0];
let assisted = false, shotRecord = [], session = null, currentWin = null, boardLoad = 0, submission = null, activeRecord = null;
let round = newRound(room), visible = cloneBoard(round.board), aim = { power: 0 }, charge = 0, held = false, started = false, phase = 'ready', wave = 1, shownScore = 0, shownCollected = { ...round.collected }, epoch = 0, lastFlight = null;
const scoreDialog = el('leaderboard-dialog');
let scoresFocus = null, activityLoad = 0;
let activityStorage = null;
try {
    activityStorage = localStorage;
}
catch { }
const activity = new RoundActivity(activityStorage, () => void loadActivity());
let roundActivity = null;
let drag = null;
let bands = [], ringShots = [], bandKey = '';
// The shot whose bumpers, ring and gauge are on screen; it trails round.shots while a dot is in flight.
let shownShot = 0, shotLog = [];
const lessonKey = 'dotfall.first-room-tips.v1';
let lessonStep = 0, lessonClosed = Boolean(progress.stars[ROOMS[0].id]);
try {
    lessonClosed = lessonClosed || localStorage.getItem(lessonKey) === 'done';
}
catch { }
function closeLesson() { lessonClosed = true; try {
    localStorage.setItem(lessonKey, 'done');
}
catch { } renderLesson(); }
function renderLesson() {
    const intro = room.id === ROOMS[0].id, show = intro && !lessonClosed && ['ready', 'aiming', 'end'].includes(phase), step = phase === 'end' ? 2 : lessonStep;
    const card = el('first-room-tips');
    card.hidden = !intro || lessonClosed;
    card.style.visibility = show ? '' : 'hidden';
    card.inert = !show;
    el('replay-tips').hidden = !intro || !lessonClosed;
    const titles = ['1 / 3 · Pull & release', '2 / 3 · Match four', '3 / 3 · Clear every goal'];
    const copy = [held || drag && drag.dy >= geometry().cell * .25 ? 'Let go to shoot. The side numbers show the destination column.' : 'Pull the dot down; release to shoot. More pull goes farther left.',
        'Line up 4 of one color: across, up/down, or diagonal.',
        round.outcome === 'won' ? 'You cleared both color goals! That wins the room.' : `Clear ${room.goals.R} red + ${room.goals.B} blue within ${room.shots} shots. Score alone won’t win.`];
    if (show) {
        for (const [id, text] of [['tip-title', titles[step]], ['tip-copy', copy[step]], ['tip-next', step === 2 ? 'Got it' : 'Next tip']])
            if (el(id).textContent !== text)
                el(id).textContent = text;
        el('tip-match').hidden = step !== 1;
    }
    el('launcher').classList.toggle('teach-pull', show && step === 0);
    el('board-frame').classList.toggle('teach-match', show && step === 1);
    for (const id of ['goal-strip', 'goals'])
        el(id).classList.toggle('teach-goals', show && step === 2);
}
const account = new AccountUI({ get: () => progress, set: p => { progress = p; }, changed: () => { dress(); renderRooms(); renderWardrobe(); render(); } });
const aimClock = new AimClock();
let overtimeAnnounced = false, clockStarted = false, roundClockId = null, clockOpening = null, clockFailed = false;
function beginClock(remote = true) {
    if (clockStarted || timeTarget(room) === null)
        return;
    clockStarted = true;
    aimClock.start();
    if (!remote)
        return;
    const id = crypto.randomUUID(), token = epoch;
    roundClockId = id;
    clockOpening = clockRequest({ action: 'start', id, roomId: room.id }).then(r => { if (token === epoch && !r.valid)
        clockFailed = true; }).catch(() => { if (token === epoch)
        clockFailed = true; });
}
async function pauseClock(power, sequence, token) {
    aimClock.pause();
    if (clockOpening)
        await clockOpening;
    if (token !== epoch || !roundClockId || clockFailed)
        return;
    try {
        const r = await clockRequest({ action: 'pause', id: roundClockId, power, sequence });
        if (token === epoch) {
            aimClock.minimum(r.elapsedMs);
            if (!r.valid)
                clockFailed = true;
        }
    }
    catch {
        if (token === epoch)
            clockFailed = true;
    }
}
async function resumeClock(token) {
    if (token !== epoch || !clockStarted)
        return;
    if (roundClockId && !clockFailed)
        try {
            const r = await clockRequest({ action: 'resume', id: roundClockId, sequence: round.shots });
            if (token === epoch && !r.valid)
                clockFailed = true;
        }
        catch {
            if (token === epoch)
                clockFailed = true;
        }
    if (token === epoch)
        aimClock.start();
}
function drawTimer() {
    const target = timeTarget(room), elapsed = aimClock.elapsed(), timer = el('timer-left');
    timer.textContent = target === null ? 'Open' : elapsed > target ? 'Overtime' : formatTime(target - elapsed);
    timer.parentElement?.classList.toggle('expired', target !== null && elapsed > target);
    if (!overtimeAnnounced && clockStarted && target !== null && elapsed > target && interactive()) {
        overtimeAnnounced = true;
        audio.effect('overtime');
        buzz([12, 30, 12]);
    }
    el('scores-timer-note').textContent = phase === 'end' ? 'Round finished. Take your time.' : target === null ? 'Endless has no time limit.' : !clockStarted ? 'Clock starts on your first pull.' : `Time left: ${timer.textContent}. Aiming time continues while you browse.`;
    timer.setAttribute('aria-label', target === null ? 'Endless has no time limit' : `Aiming ${formatTime(elapsed)} of ${formatTime(target)}. ${clockStarted ? '' : 'Starts on your first pull.'}`);
}
const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const mode = () => room.endless ? 'endless' : dailyDate(room.id) ? 'daily' : 'rooms';
const earned = (reward) => (!reward.accountOnly || account.member) && lifetimeStars(progress) >= reward.stars;
// Only rewards that have been earned are ever shown, whatever storage says.
function dress() { const hat = HATS.find(h => h.id === progress.wear.hat), cabinet = CABINETS.find(c => c.id === progress.wear.cabinet); wearHat(hat && earned(hat) ? hat.id : 'none'); el('arena').dataset.theme = cabinet && earned(cabinet) ? cabinet.id : 'lavender'; }
function buzz(pattern) { haptics.pulse(pattern); }
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const haptics = new GameHaptics(hapticControls, reduced);
const waits = new Map(), animations = new Set(), flights = new Set();
const audio = new GameAudio((message, needsGesture) => { el('audio-note').textContent = message; el('enable-audio').hidden = !needsGesture; const playing = audio.diagnostics().playing; el('equalizer').classList.toggle('playing', playing); syncMusicButton(); });
function delay(ms, token) { return new Promise(resolve => { const id = setTimeout(() => { waits.delete(id); resolve(token === epoch); }, reduced.matches ? 40 : ms); waits.set(id, resolve); }); }
function interactive() { return !scoreDialog.open && (phase === 'ready' || phase === 'aiming') && round.outcome === 'playing'; }
function say(message) { el('message').textContent = message; }
function summary() { return { timer: { elapsedMs: aimClock.elapsed(), targetMs: timeTarget(room), started: clockStarted }, room: { id: room.id, name: room.name, shotBudget: room.shots, goals: { ...room.goals }, seed: room.endless?.seed ?? null }, mode: mode(), ring: ringAt(room, shownShot), lifetimeStars: lifetimeStars(progress), streak: liveStreak(progress, localDate()), endlessBest: progress.endless, rulesVersion: RULES_VERSION, assisted, phase, started, aim: { ...aim }, shotsUsed: round.shots, shotsRemaining: room.shots - round.shots, score: shownScore, collected: { ...shownCollected }, outcome: round.outcome, board: visible.map(c => [...c]), reserveCursors: [...round.cursors], lastFlight: lastFlight ? { column: lastFlight.column === null ? null : lastFlight.column + 1, reason: lastFlight.reason, rebounds: lastFlight.rebounds, bumperHits: lastFlight.collisions.filter(c => c.target === 'bumper').length } : null, audio: audio.diagnostics(), haptics: { enabled: haptics.enabled, available: haptics.available } }; }
function showBoard(data) {
    const body = el('leaderboard-body');
    body.replaceChildren();
    const compact = el('top-three');
    compact.replaceChildren();
    for (const entry of data.top.slice(0, 3)) {
        const li = document.createElement('li'), name = document.createElement('span'), score = document.createElement('strong');
        name.textContent = entry.name;
        score.textContent = String(entry.score);
        li.append(name, score);
        compact.append(li);
    }
    el('top-three-note').textContent = data.top.length ? '' : 'No verified scores yet. Your first win could lead the board.';
    for (const entry of data.top) {
        const tr = document.createElement('tr');
        for (const value of [entry.rank, entry.name, entry.score, entry.shotsLeft]) {
            const td = document.createElement('td');
            td.textContent = String(value);
            tr.append(td);
        }
        body.append(tr);
    }
    el('board-note').textContent = data.top.length ? '' : 'No verified scores yet. Yours could be first.';
}
async function loadActivity() {
    const token = ++activityLoad, id = room.id;
    el('activity-summary').textContent = 'Loading round activity.';
    el('activity-detail').textContent = 'Loading round activity.';
    try {
        const data = await getActivity(id);
        if (token !== activityLoad)
            return;
        const since = data.trackingSince ? new Date(data.trackingSince).toISOString().slice(0, 10) : null;
        el('activity-summary').textContent = data.starts ? data.starts + ' round' + (data.starts === 1 ? '' : 's') + ' started · ' + data.completions + ' completed' : 'No rounds recorded yet. Launch the first shot!';
        el('activity-detail').textContent = since ? 'For this room and rules version since ' + since + ' (UTC): ' + data.starts + ' rounds started and ' + data.completions + ' completed.' : 'No rounds recorded for this room and rules version since activity tracking was added.';
    }
    catch {
        if (token === activityLoad) {
            el('activity-summary').textContent = 'Activity unavailable. You can still play.';
            el('activity-detail').textContent = 'Activity is unavailable right now; counts are not known.';
        }
    }
}
async function loadBoard() {
    const token = ++boardLoad, id = room.id, date = dailyDate(id), label = date ? room.name + ' · ' + date : room.name;
    el('leaderboard-room').textContent = label;
    el('compact-room').textContent = label;
    el('leaderboard-left').textContent = room.endless ? 'Shots' : 'Left';
    el('leaderboard-body').replaceChildren();
    el('top-three').replaceChildren();
    el('board-note').textContent = 'Loading scores.';
    el('top-three-note').textContent = 'Loading scores.';
    void loadActivity();
    try {
        const data = await getBoard(id);
        if (token === boardLoad)
            showBoard(data);
    }
    catch (e) {
        if (token === boardLoad) {
            const note = e instanceof Error ? e.message : 'Leaderboard unavailable. You can still play.';
            el('board-note').textContent = note;
            el('top-three-note').textContent = note;
        }
    }
}
function openScores() {
    if (!['ready', 'end'].includes(phase) || scoreDialog.open)
        return;
    if (held)
        easePull();
    scoresFocus = document.activeElement;
    scoreDialog.showModal();
    document.documentElement.classList.add('scores-open');
    drawTimer();
    void loadBoard();
}
scoreDialog.addEventListener('close', () => { document.documentElement.classList.remove('scores-open'); scoresFocus?.focus({ preventScroll: true }); });
function rankLine(data) { if (data.ranked === false)
    return 'Saved in your history. Outside the time target or timing unavailable — not ranked.'; const best = data.personal; return best ? `${data.newBest ? 'New best!' : 'Your best ' + best.bestScore + ' ·'} #${best.rank} of ${best.total}` : 'Win verified.'; }
function storedWin() { try {
    return pendingWin(localStorage);
}
catch {
    return null;
} }
function preserveWin(record) { try {
    return rememberWin(localStorage, record);
}
catch {
    return false;
} }
function discardWin() { try {
    forgetWin(localStorage);
}
catch { } }
async function saveRecord(record) {
    if (submission) {
        const same = activeRecord === record;
        await submission;
        if (!same)
            await saveRecord(record);
        return;
    }
    activeRecord = record;
    const token = epoch;
    const ranking = document.getElementById('win-ranking');
    if (currentWin === record && ranking)
        ranking.textContent = 'Verifying your win…';
    el('remove-score').disabled = true;
    submission = (async () => {
        try {
            const data = await submitWin(record);
            if (data.profile && session?.signedIn)
                account.apply(data.profile);
            if (JSON.stringify(storedWin()) === JSON.stringify(record))
                discardWin();
            if (record.roomId === room.id) {
                boardLoad++;
                showBoard(data);
            }
            else
                void loadBoard();
            if (token === epoch && currentWin === record) {
                el('win-ranking').textContent = rankLine(data);
                const retry = document.getElementById('retry-score');
                if (retry)
                    retry.hidden = true;
            }
        }
        catch (e) {
            if (token === epoch && currentWin === record)
                rankFailure(e instanceof Error ? e.message : 'Score could not be saved.');
            else
                el('board-note').textContent = 'Your previous win could not be saved. Retry scores to try again.';
        }
        finally {
            submission = null;
            activeRecord = null;
            el('remove-score').disabled = false;
        }
    })();
    await submission;
}
function rankFailure(message) { const target = document.getElementById('win-ranking'); if (!target)
    return; target.textContent = message; const retry = document.createElement('button'); retry.id = 'retry-score'; retry.className = 'quiet'; retry.textContent = 'Retry score'; target.append(document.createElement('br'), retry); bindButton('retry-score', () => void initializeScores()); }
function rankWin() {
    const target = el('win-ranking');
    if (assisted) {
        target.textContent = 'Played with ChatGPT — not ranked';
        return;
    }
    currentWin ??= { roomId: room.id, rulesVersion: RULES_VERSION, assisted: false, shots: shotRecord.map(a => ({ ...a })), ...(roundClockId ? { clockId: roundClockId } : {}), ...(room.endless ? { seed: room.endless.seed } : {}) };
    const saved = preserveWin(currentWin);
    if (session?.signedIn) {
        void saveRecord(currentWin);
        return;
    }
    if (!session) {
        rankFailure('Scores are unavailable right now. Retry after reconnecting.');
        return;
    }
    target.replaceChildren();
    const link = document.createElement('a');
    link.id = 'score-signin';
    link.href = '/signin-with-chatgpt?return_to=%2F';
    link.target = '_top';
    link.textContent = 'Sign in with ChatGPT to put this on the board';
    target.append(link);
    if (!saved) {
        const note = document.createElement('p');
        note.textContent = 'This browser cannot keep the win through sign-in. Sign in, then play again to rank a win.';
        target.append(note);
    }
    const privacy = document.createElement('small');
    privacy.textContent = 'Site editors can read the database, including player emails.';
    target.append(privacy);
}
async function initializeScores() {
    try {
        session = await getSession();
        el('signout').hidden = !session.signedIn;
        el('remove-score').hidden = !session.signedIn;
        await account.initialize(session);
        const record = storedWin();
        if (phase === 'end' && (round.outcome === 'won' || room.endless) && !assisted && currentWin)
            rankWin();
        else if (session.signedIn && record)
            await saveRecord(record);
    }
    catch {
        session = null;
        account.render();
    }
    void loadBoard();
}
function renderRooms() {
    const now = mode(), date = localDate(), streak = liveStreak(progress, date), done = progress.daily[dailyDate(room.id) ?? date] ?? 0;
    el('mode-picker').innerHTML = [['rooms', 'Rooms'], ['daily', 'Daily'], ['endless', 'Endless']].map(([id, label]) => `<button id="mode-${id}" class="mode-button" aria-pressed="${id === now}" ${id === 'daily' && !dailyRoom(date) ? 'disabled' : ''}>${label}${id === 'daily' && streak ? ` <b aria-label="streak ${streak}">${streak}</b>` : ''}</button>`).join('');
    bindButton('mode-rooms', () => { if (mode() !== 'rooms') {
        room = lastRoom;
        restart();
    } });
    bindButton('mode-daily', () => { const today = dailyRoom(localDate()); if (today && room.id !== today.id) {
        room = today;
        restart();
    } });
    bindButton('mode-endless', () => { if (mode() !== 'endless') {
        room = endlessRoom(newSeed());
        restart();
    } });
    el('room-picker').innerHTML = now === 'rooms' ? ROOMS.map((r, i) => `<button id="room-${r.id}" class="room-button" aria-pressed="${r === room}" ${unlocked(progress, i) ? '' : 'disabled'} aria-label="Room ${i + 1}, ${r.name}, ${progress.stars[r.id] ?? 0} stars${unlocked(progress, i) ? '' : ', locked'}"><span>${i + 1}</span><span>${'★'.repeat(progress.stars[r.id] ?? 0) || '☆'}</span></button>`).join('')
        : `<p id="mode-note" class="mode-note">${now === 'daily' ? `${dailyDate(room.id)} · ${done ? '★'.repeat(done) + '☆'.repeat(3 - done) : 'Not cleared yet'} · Streak ${streak} ${streak === 1 ? 'day' : 'days'} · Best ${progress.streak.best}` : `Best run ${progress.endless} points · A new board every run`}</p>`;
    if (now === 'rooms')
        for (const r of ROOMS)
            bindButton(`room-${r.id}`, () => { room = lastRoom = r; restart(); });
}
function renderWardrobe() {
    const total = lifetimeStars(progress), next = [...HATS, ...CABINETS].map(r => r.stars).filter(n => n > total).sort((a, b) => a - b)[0];
    el('wardrobe-note').textContent = `${total} lifetime ${total === 1 ? 'star' : 'stars'}.${next ? ` Next unlock at ${next}.` : ' Everything is unlocked.'}${account.member ? '' : ' Sign in for Starlight halo and Midnight.'}`;
    const row = (kind, items) => items.map(r => `<button id="${kind}-${r.id}" class="reward" aria-pressed="${progress.wear[kind] === r.id && earned(r)}" ${earned(r) ? '' : 'disabled'}>${r.name}${earned(r) ? '' : ` <small>${r.accountOnly && !account.member ? 'Sign in' : r.stars + '★'}</small>`}</button>`).join('');
    el('hats').innerHTML = row('hat', HATS);
    el('cabinets').innerHTML = row('cabinet', CABINETS);
    for (const [kind, items] of [['hat', HATS], ['cabinet', CABINETS]])
        for (const r of items)
            bindButton(`${kind}-${r.id}`, () => { progress.wear[kind] = r.id; account.cache(); dress(); renderWardrobe(); render(); void account.sync(); });
}
function render(frame) {
    for (const id of ['open-leaderboard', 'open-top-scores'])
        el(id).disabled = !['ready', 'end'].includes(phase);
    drawTimer();
    if (frame) {
        visible = cloneBoard(frame.board);
        shownScore = frame.score;
        shownCollected = { ...frame.collected };
        if (frame.wave)
            wave = frame.wave;
    }
    const run = Boolean(room.endless), wanted = COLORS.filter(c => room.goals[c]);
    el('score').textContent = String(shownScore);
    el('shots').textContent = String(run ? round.shots : room.shots - round.shots);
    el('shots-label').textContent = run ? 'Shots' : 'Shots left';
    el('multiplier').textContent = `×${wave}`;
    el('room-name').textContent = room.name.toUpperCase();
    el('goal-help').textContent = run ? 'Score as much as you can. The run ends when a stack reaches the top.' : `Collect ${wanted.map(c => `${room.goals[c]} ${NAMES[c]}`).join(', ')} in ${room.shots} shots. Connect 4 in a straight line.`;
    el('star-help').textContent = run ? `Best run ${progress.endless} points` : `★ Clear · ★★ ${room.stars.shotsLeft} shots left · ★★★ ${room.stars.score} points · gold and ranking within ${formatTime(timeTarget(room))} aiming time. Clock starts on the first pull and pauses for flight and cascades.`;
    const cell = (x) => `${x.column}:${x.row}`, clear = new Set(frame?.kind === 'clear' ? frame.cells.map(cell) : []), opened = new Set(frame?.kind === 'clear' ? frame.unlocked.map(cell) : []), landed = new Set(frame?.kind === 'placed' || frame?.kind === 'refill' ? frame.cells.map(cell) : []);
    // The rest of the cast cheers while a line clears.
    el('board').innerHTML = visible.flatMap((stack, c) => stack.map((piece, r) => {
        const id = `${c}:${r}`, state = clear.has(id) ? 'clearing' : opened.has(id) ? 'unlocking' : landed.has(id) ? 'landing' : frame?.kind === 'gravity' ? 'falling' : frame?.kind === 'clear' ? 'cheer' : '';
        return `<div class="piece ${state}${isLocked(piece) ? ' locked' : ''}" style="left:${c * 100 / 7}%;top:${(7 - r) * 100 / 8}%;--col:${c}" data-color="${piece}" data-cell="${id}">${dotling(colorOf(piece), 0, clear.has(id))}${isLocked(piece) ? '<span class="lock" role="img" aria-label="locked"></span>' : ''}</div>`;
    })).join('');
    el('column-labels').innerHTML = Array.from({ length: 7 }, (_, c) => `<span>${c + 1}</span>`).join('');
    const current = queuedPiece(room, round.shots);
    el('launcher').innerHTML = current && round.outcome === 'playing' && phase !== 'flight' ? `<div class="plunger-dot">${dotling(current)}</div>` : '';
    el('launcher').setAttribute('aria-label', current ? `${NAMES[current]} on the plunger. Pull back, then let go. The farther the pull, the more power. Down and Up arrows pull and ease by five percent, Right and Left by one, Enter lets go. Pull ${Math.round(aim.power)} percent.` : 'Round complete');
    el('launcher').setAttribute('aria-disabled', String(!interactive()));
    el('current-name').textContent = current && round.outcome === 'playing' ? NAMES[current] : '';
    el('next-pieces').innerHTML = round.outcome === 'playing' ? [1, 2].map(i => queuedPiece(room, round.shots + i)).filter((c) => Boolean(c)).map(c => dotling(c)).join('') : '';
    el('goals').innerHTML = run ? `<div class="goal run-goal"><div class="goal-copy"><strong>This run</strong><span>${shownScore} points · best ${progress.endless}</span></div></div>` : wanted.map(c => { const goal = room.goals[c], done = shownCollected[c] >= goal; return `<div class="goal ${done ? 'done' : ''}" aria-label="${NAMES[c]}: ${Math.max(0, goal - shownCollected[c])} remaining">${dotling(c, 0, done)}<div class="goal-copy"><strong>${NAMES[c]}</strong><span>${done ? 'Collected!' : 'still to collect'}</span><div class="goal-progress"><i style="width:${Math.min(100, shownCollected[c] / goal * 100)}%"></i></div></div><span class="goal-count">${done ? '✓' : Math.max(0, goal - shownCollected[c])}</span></div>`; }).join('');
    el('goal-strip').innerHTML = wanted.map(c => { const left = Math.max(0, room.goals[c] - shownCollected[c]); return `<div class="mini-goal ${left ? '' : 'done'}" aria-label="${NAMES[c]}: ${left} remaining">${dotling(c, 0, !left)}<b>${left || '✓'}</b></div>`; }).join('');
    el('waiting').innerHTML = Array.from({ length: WIDTH }, (_, c) => { const piece = waitingPiece(room, c, round.cursors[c]); return `<span>${piece ? dotling(piece) : ''}</span>`; }).join('');
    el('power-label').textContent = drag || held || lastFlight ? `${Math.round(aim.power)}%` : '✧';
    el('board').setAttribute('aria-busy', String(phase === 'winding' || phase === 'flight' || phase === 'resolving'));
    renderLesson();
    drawField();
}
function geometry() { const board = el('board').getBoundingClientRect(), arena = el('arena').getBoundingClientRect(), cell = board.width / 7; return { board, arena, cell, x: board.left - arena.left, y: board.top - arena.top }; }
function drawField() {
    const { arena, cell, x, y } = geometry();
    if (!cell)
        return;
    const px = (v) => x + v * cell, py = (v) => y + v * cell, point = (a, b) => `${px(a)} ${py(b)}`;
    // The cabinet: left wall, ceiling, the arch over the lane, and the lane itself.
    const inner = LANE.x - .6, outer = LANE.x + .56, top = FIELD.ceiling - .46, floor = LANE.rest + LANE.travel + 1.1, left = -.16, gate = LANE.top + .35;
    // The pull knob sticks out below the cabinet and travels with the plunger.
    const pulled = compression(charge), grip = Math.max(cell * .42, 15), knobRest = arena.height + grip * .7, knob = knobRest + pulled * cell;
    const shell = `M ${point(left, 0)} L ${point(left, top)} L ${point(EXIT.x, top)} A ${(outer - EXIT.x) * cell} ${(LANE.top - top) * cell} 0 0 1 ${point(outer, LANE.top)} L ${point(outer, floor)} L ${point(inner, floor)} L ${point(inner, gate)}`;
    const well = `M ${point(inner, gate)} L ${point(inner, floor)} L ${point(outer, floor)} L ${point(outer, LANE.top)} A ${(outer - EXIT.x) * cell} ${(LANE.top - top) * cell} 0 0 0 ${point(EXIT.x, top)} L ${point(EXIT.x, FIELD.ceiling + .5)} A ${(inner - EXIT.x) * cell} ${(gate - FIELD.ceiling - .5) * cell} 0 0 1 ${point(inner, gate)} Z`;
    const cap = LANE.rest + .5 + pulled, coils = 7, spring = Array.from({ length: coils + 1 }, (_, i) => `${i ? 'L' : 'M'} ${px(LANE.x + (i === 0 || i === coils ? 0 : i % 2 ? .26 : -.26))} ${py(cap + (floor - cap) * i / coils)}`).join(' ');
    // Only the introductory Drop Room teaches pull distance with column guides.
    const showGuide = room.id === ROOMS[0].id;
    const key = room.id + (room.endless?.seed ?? '') + round.board.map(c => c.length).join('') + '/' + round.shots;
    if (key !== bandKey && (phase === 'ready' || phase === 'aiming' || phase === 'end' || !bandKey)) {
        bandKey = key;
        shownShot = round.shots;
        bands = showGuide ? pullBands(round.board, bumpersAt(room, shownShot)) : [];
        ringShots = showGuide ? ringPulls(round, room) : [];
    }
    const at = (p) => py(LANE.rest + .5 + compression(p)), strip = px(outer + .1), size = Math.max(8, cell * .27), mark = LANE.rest + .5 + compression(aim.power);
    const gauge = bands.map(b => {
        const y0 = at(b.from - .5), y1 = at(b.to + .5), kind = b.bumper ? 'band-bumper' : b.column === null ? 'band-full' : b.column % 2 ? 'band-odd' : 'band-even', label = b.bumper ? '✦' : b.column === null ? '' : String(b.column + 1);
        return `<rect class="band ${kind}" x="${strip}" y="${y0}" width="${cell * .12}" height="${Math.max(0, y1 - y0)}"/>${label && b.to - b.from >= 2 ? `<text class="band-label" x="${strip + cell * .34}" y="${(y0 + y1) / 2}" font-size="${size}">${label}</text>` : ''}`;
    }).join('')
        // Pulls that thread the lit ring are marked in the ring's own color.
        + ringShots.filter((p, i) => ringShots[i - 1] !== p - 1).map(from => { let to = from; while (ringShots.includes(to + 1))
            to++; return `<rect class="band-ring" x="${strip - cell * .05}" y="${at(from - .5)}" width="${cell * .22}" height="${Math.max(2, at(to + .5) - at(from - .5))}" rx="2"/>`; }).join('');
    const ring = ringAt(room, shownShot), target = ring && round.outcome === 'playing' ? `<circle class="ring" cx="${px(ring.x)}" cy="${py(ring.y)}" r="${cell * .27}"/><circle class="ring-core" cx="${px(ring.x)}" cy="${py(ring.y)}" r="${cell * .07}"/>` : '';
    const guideMark = showGuide ? `<path class="gauge-mark" d="M ${point(outer - .03, mark)} l ${-.24 * cell} ${-.13 * cell} v ${.26 * cell} Z"/>` : '';
    const rails = el('field-rails');
    rails.setAttribute('viewBox', `0 0 ${arena.width} ${arena.height}`);
    rails.innerHTML = `<path class="lane-well" d="${well}"/><path class="rail-shadow" d="${shell}"/><path class="rail" d="${shell}"/>${target}<path class="gate" d="M ${point(inner, gate)} L ${point(inner - .32, LANE.top - .2)}"/>${gauge}${guideMark}<path class="spring" d="${spring}"/><path class="rod" d="M ${point(LANE.x, cap)} V ${knob}"/><path class="plunger-cap" d="M ${point(LANE.x - .4, cap)} H ${px(LANE.x + .4)}"/><circle class="knob" cx="${px(LANE.x)}" cy="${knob}" r="${grip}"/><circle class="knob-shine" cx="${px(LANE.x) - grip * .3}" cy="${knob - grip * .3}" r="${grip * .28}"/>`;
    // The grab zone covers the lane from the dot to the knob; the dot rides the cap.
    const launcher = el('launcher'), width = Math.max(cell * 1.3, 48), zoneTop = LANE.rest - .6;
    launcher.style.width = `${width}px`;
    launcher.style.left = `${px(LANE.x) - width / 2}px`;
    launcher.style.top = `${py(zoneTop)}px`;
    launcher.style.height = `${knobRest + grip + 6 - py(zoneTop)}px`;
    el('tray').style.minHeight = `${LANE.travel * cell + grip * 1.7 - 12}px`;
    const dot = launcher.firstElementChild;
    if (dot) {
        dot.style.width = dot.style.height = `${cell}px`;
        dot.style.left = `${(width - cell) / 2}px`;
        dot.style.top = `${(LANE.rest - .5 - zoneTop) * cell}px`;
        dot.style.transform = `translateY(${pulled * cell}px)`;
    }
    el('bumpers').innerHTML = bumpersAt(room, shownShot).map((b, i) => `<div class="bumper bumper-${i}" style="left:${px(b.x - b.r)}px;top:${py(b.y - b.r)}px;width:${b.r * 2 * cell}px;height:${b.r * 2 * cell}px"><span>${i % 2 ? '✦' : '✧'}</span></div>`).join('');
}
async function flight(color, shot, token, ring) {
    const board = el('board'), box = board.getBoundingClientRect(), size = box.width / 7, node = document.createElement('div');
    node.className = 'flying';
    node.style.width = `${size}px`;
    node.style.height = `${size}px`;
    node.innerHTML = dotling(color);
    document.body.append(node);
    flights.add(node);
    if (reduced.matches)
        node.hidden = true;
    const times = new Set(shot.collisions.map(hit => hit.t));
    const keys = shot.path.filter((p, i) => i % 3 === 0 || times.has(p.t) || i === shot.path.length - 1).map(p => ({ transform: `translate(${box.left + (p.x - .5) * size}px,${box.top + (p.y - .5) * size}px) rotate(${p.t * 90}deg)`, offset: p.t / shot.impact.t }));
    const duration = reduced.matches ? 40 : Math.max(380, shot.impact.t * 650), animation = node.animate(keys, { duration, easing: 'linear', fill: 'forwards' });
    animations.add(animation);
    const hits = shot.collisions;
    let cursor = 0, seek = 0, rung = false, running = true, request = 0;
    board.classList.add('watching');
    const play = (target, frames, ms) => { const effect = target.animate(frames, { duration: ms }); animations.add(effect); void effect.finished.catch(() => { }).finally(() => animations.delete(effect)); };
    const impact = () => {
        const time = Number(animation.currentTime ?? 0) / duration * shot.impact.t;
        // The cast leans toward the dot as it flies.
        while (seek < shot.path.length - 1 && shot.path[seek + 1].t <= time)
            seek++;
        board.style.setProperty('--ball', shot.path[seek].x.toFixed(2));
        if (ring && !rung && ring.t <= time && token === epoch) {
            rung = true;
            audio.effect('ring');
            buzz(14);
            shownScore += RING_BONUS;
            el('score').textContent = String(shownScore);
            document.querySelector('#field-rails .ring')?.classList.add('hit');
            say(`Through the ring! +${RING_BONUS}`);
        }
        while (cursor < hits.length && hits[cursor].t <= time && token === epoch) {
            const hit = hits[cursor++];
            if (hit.target !== 'bumper') {
                audio.effect('rail');
                buzz(5);
                continue;
            }
            const bumper = el('bumpers').children[hit.bumper];
            audio.effect('rebound', hit.bumper);
            buzz(18);
            // A struck bumper kicks, and the cabinet takes the knock.
            if (bumper) {
                bumper.dataset.hit = String(hit.t);
                play(bumper, reduced.matches ? [{ filter: 'brightness(1.35)' }, { filter: 'none' }] : [{ filter: 'brightness(1.5)', transform: 'scale(1.3)' }, { filter: 'brightness(1.1)', transform: 'scale(.94)' }, { filter: 'none', transform: 'none' }], reduced.matches ? 80 : 260);
            }
            if (!reduced.matches)
                play(el('arena'), [{ transform: 'none' }, { transform: 'translate(2px,-1px)' }, { transform: 'translate(-2px,1px)' }, { transform: 'none' }], 150);
        }
        if (running && token === epoch)
            request = requestAnimationFrame(impact);
    };
    request = requestAnimationFrame(impact);
    try {
        await animation.finished;
        if (token === epoch)
            impact();
    }
    catch { }
    finally {
        running = false;
        cancelAnimationFrame(request);
        animations.delete(animation);
        flights.delete(node);
        node.remove();
        board.classList.remove('watching');
        board.style.removeProperty('--ball');
    }
    return token === epoch;
}
async function launch(source = 'pull') {
    if (scoreDialog.open || phase !== 'ready' || round.outcome !== 'playing')
        return false;
    if (!started)
        start();
    beginClock(source !== 'tool');
    const result = fireShot(round, room, aim);
    if (!result)
        return false;
    const { shot, turn, state: next, ring } = result, color = queuedPiece(room, round.shots), token = epoch, power = Math.round(aim.power), bumped = shot.collisions.some(hit => hit.target === 'bumper');
    phase = 'winding';
    await pauseClock(power, round.shots + 1, token);
    if (token !== epoch)
        return false;
    // A tool launch winds the plunger back first, as a pull would.
    if (source === 'tool') {
        phase = 'winding';
        charge = aim.power;
        render();
        if (!await delay(140, token))
            return false;
    }
    if (source === 'tool')
        assisted = true;
    if (!roundActivity)
        roundActivity = activity.start(room, aim);
    shotRecord.push({ ...aim });
    shotLog.push(!turn ? '✕' : bumped ? '✦' : ring ? '◎' : '●');
    lastFlight = shot;
    phase = 'flight';
    charge = 0;
    held = false;
    round = next;
    say(`${NAMES[color]} is on the way…`);
    audio.resetPull();
    audio.effect('launch', power);
    buzz(10);
    render();
    if (!await flight(color, shot, token, ring))
        return false;
    phase = 'resolving';
    if (turn) {
        audio.effect('land');
        buzz(6);
        // The clear that wins the room gets a longer beat of its own.
        const finale = next.outcome === 'won' ? turn.frames.map(f => f.kind).lastIndexOf('clear') : -1;
        for (const [index, frame] of turn.frames.entries()) {
            if (token !== epoch)
                return false;
            const last = index === finale;
            if (frame.kind === 'clear') {
                const count = frame.cells.length + frame.unlocked.length;
                audio.effect(last ? 'finale' : frame.unlocked.length && !frame.cells.length ? 'unlock' : 'cascade', frame.wave);
                buzz(last ? [30, 40, 30, 40, 60] : 12 + 6 * frame.wave);
                say(frame.unlocked.length && !frame.cells.length ? 'Unlocked! Match them once more to clear them.' : `${count} connected · cascade ×${frame.wave}`);
                el('score-pop').textContent = `+${count * 10 * frame.wave}`;
                el('score-pop').hidden = false;
                el('arena').classList.toggle('finale', last);
            }
            else if (frame.kind === 'refill') {
                audio.effect('refill');
                say('A few friends join the board…');
            }
            render(frame);
            if (!await delay(frame.kind === 'placed' ? 130 : frame.kind === 'clear' ? (last ? 900 : 380) : frame.kind === 'gravity' ? 220 : 260, token))
                return false;
            el('score-pop').hidden = true;
        }
    }
    else {
        audio.effect('miss');
        buzz([18, 30, 10]);
        say(shot.reason === 'full' ? 'That stack is full. Shot spent.' : 'That one never settled. Shot spent.');
        if (!await delay(450, token))
            return false;
    }
    el('arena').classList.remove('finale');
    if (room.id === ROOMS[0].id && !lessonClosed)
        lessonStep = Math.max(lessonStep, Math.min(2, round.shots));
    shownShot = round.shots;
    visible = cloneBoard(round.board);
    shownScore = round.score;
    shownCollected = { ...round.collected };
    wave = 1;
    phase = round.outcome === 'playing' ? 'resolving' : 'end';
    render();
    if (phase === 'end')
        showEnd();
    else {
        await resumeClock(token);
        if (token !== epoch)
            return false;
        phase = 'ready';
        render();
    }
    if (phase !== 'end' && turn)
        say(`${power}% · ${ring ? `ring +${RING_BONUS} · ` : ''}${shot.rebounds ? `${shot.rebounds} rebound${shot.rebounds === 1 ? '' : 's'} · ` : ''}${turn.frames.some(f => f.kind === 'clear') ? `Nice cascade from column ${shot.column + 1}.` : `Landed in column ${shot.column + 1}.`}`);
    announce();
    return true;
}
function announce() { const run = Boolean(room.endless); el('accessible-status').textContent = `${room.name}. ${phase === 'end' ? (round.outcome === 'won' ? 'You did it!' : run ? 'Run over.' : 'Try again.') : 'Ready.'} Score ${shownScore}. ${run ? `${round.shots} shots taken.` : `${room.shots - round.shots} shots remaining.`} ${COLORS.filter(c => room.goals[c]).map(c => `${NAMES[c]} ${Math.max(0, room.goals[c] - shownCollected[c])} remaining`).join('. ')} Power ${Math.round(aim.power)} percent.`; }
function showEnd() {
    if (roundActivity)
        activity.complete(roundActivity, shotRecord);
    const won = round.outcome === 'won', run = Boolean(room.endless), date = dailyDate(room.id), before = lifetimeStars(progress), oldBest = progress.endless;
    let saved = true;
    if (won || run) {
        try {
            saved = saveWin(account.storage, progress, room, round, withinTime(room, aimClock.elapsed()));
        }
        catch {
            saved = saveWin({ setItem() { throw Error('Storage unavailable'); } }, progress, room, round, withinTime(room, aimClock.elapsed()));
        }
        renderRooms();
        renderWardrobe();
    }
    const stars = Math.min(earnedStars(room, round), withinTime(room, aimClock.elapsed()) ? 3 : 2), record = run && round.score > oldBest, after = lifetimeStars(progress), gifts = [...HATS, ...CABINETS].filter(r => r.stars > before && r.stars <= after).map(r => r.name);
    audio.effect(won || record ? 'won' : 'lost');
    buzz(won || record ? [25, 35, 25, 35, 50] : [20, 40, 12]);
    const panel = el('end-panel'), next = !run && !date ? ROOMS[ROOMS.indexOf(room) + 1] : undefined, share = run || (won && (stars === 3 || Boolean(date))), streak = date ? liveStreak(progress, date) : 0;
    panel.hidden = false;
    panel.innerHTML = `<div class="end-cast">${COLORS.map(c => dotling(c, 0, won || record)).join('')}</div><h2>${run ? (record ? 'New best run!' : 'Run over') : won ? 'You did it!' : 'One more round?'}</h2>`
        + `<p>${run ? 'A stack reached the top.' : won ? (date ? `Daily room cleared · streak ${streak} ${streak === 1 ? 'day' : 'days'}` : 'Room goals collected.') : round.shots >= room.shots ? 'Out of shots. Try a different pull.' : 'The board is full. Give it another go.'}</p>`
        + (won ? `<p class="win-stars" aria-label="${stars} stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p>` : '')
        + `<p>Final score <strong>${round.score}</strong> · ${run ? `${round.shots} shots · best ${progress.endless}` : `${room.shots - round.shots} shots left`}</p>`
        + (timeTarget(room) !== null ? `<p id="win-time">Aiming ${formatTime(aimClock.elapsed())} · target ${formatTime(timeTarget(room))}${withinTime(room, aimClock.elapsed()) ? '' : ' · Over time: keep the win; three stars and ranking require the target.'}</p>` : '')
        + (gifts.length ? `<p id="unlock-note" class="unlock">Unlocked: ${gifts.join(', ')}</p>` : '')
        + (won || run ? '<div id="win-ranking" class="win-ranking" role="status"></div>' : '') + (saved ? '' : '<p>Progress could not be saved in this browser.</p>')
        + (share ? '<div id="share-box" class="share-box" hidden></div>' : '')
        + `<div class="end-actions">${won && next ? '<button id="next-room" class="primary">Next room</button>' : ''}<button id="play-again" class="primary">${run ? 'New run' : won ? 'Play again' : 'Try again'}</button>${share ? '<button id="share-result" class="quiet">Share</button>' : ''}</div>`;
    bindButton('play-again', () => restart(true));
    if (won && next)
        bindButton('next-room', () => { room = lastRoom = next; restart(true); });
    if (share)
        bindButton('share-result', () => void shareRun(stars));
    if (won || run) {
        void account.sync();
        rankWin();
    }
    el(won && next ? 'next-room' : 'play-again').focus();
}
async function shareRun(stars) {
    const run = Boolean(room.endless), date = dailyDate(room.id), result = { title: date ? `${room.name} · ${date}` : room.name, detail: run ? `${round.shots} shots` : `${room.shots - round.shots} shots left`, stars, score: round.score, marks: run ? '' : shotLog.join('') };
    // The card and text show at once; the device share sheet or the clipboard follows.
    const link = location.protocol.startsWith('http') ? location.origin : '', token = epoch, box = document.getElementById('share-box');
    if (!box)
        return;
    const picture = document.createElement('img'), note = document.createElement('p'), text = document.createElement('pre');
    picture.alt = 'Result card';
    picture.src = drawCard(result).toDataURL('image/png');
    note.id = 'share-note';
    note.textContent = 'Your result:';
    text.id = 'share-text';
    text.textContent = resultText(result, link);
    box.replaceChildren(picture, note, text);
    box.hidden = false;
    const how = await shareResult(result, link);
    if (token === epoch && note.isConnected)
        note.textContent = how === 'shared' ? 'Shared.' : how === 'copied' ? 'Result copied. Paste it anywhere.' : 'Copy your result:';
}
function cancelDrag() { if (!drag)
    return; audio.resetPull(); audio.effect('release'); haptics.cancel(); const { id, previous } = drag; drag = null; aim = previous; charge = 0; held = false; if (phase === 'aiming')
    phase = 'ready'; if (el('launcher').hasPointerCapture(id))
    el('launcher').releasePointerCapture(id); render(); say('Pull canceled. No shot used.'); }
function restart(forcePlay = false) {
    if (scoreDialog.open)
        scoreDialog.close();
    roundActivity = null;
    lessonStep = 0;
    // Every endless run starts from a fresh board.
    if (room.endless)
        room = endlessRoom(newSeed());
    epoch++;
    audio.cancelEffects();
    haptics.cancel();
    overtimeAnnounced = false;
    aimClock.reset();
    clockStarted = false;
    roundClockId = null;
    clockOpening = null;
    clockFailed = false;
    for (const [id, resolve] of waits) {
        clearTimeout(id);
        resolve(false);
    }
    waits.clear();
    for (const animation of animations)
        animation.cancel();
    animations.clear();
    for (const node of flights)
        node.remove();
    flights.clear();
    const id = drag?.id;
    drag = null;
    if (id !== undefined && el('launcher').hasPointerCapture(id))
        el('launcher').releasePointerCapture(id);
    round = newRound(room);
    visible = cloneBoard(round.board);
    shownCollected = { ...round.collected };
    shownScore = 0;
    wave = 1;
    aim = { power: 0 };
    charge = 0;
    held = false;
    lastFlight = null;
    phase = 'ready';
    assisted = false;
    shotRecord = [];
    shotLog = [];
    shownShot = 0;
    bandKey = '';
    currentWin = null;
    el('arena').classList.remove('finale');
    if (forcePlay)
        started = true;
    renderRooms();
    void loadBoard();
    el('end-panel').hidden = true;
    el('end-panel').innerHTML = '';
    el('score-pop').hidden = true;
    say('Pull the plunger back and let go.');
    render();
    announce();
    if (started)
        el('board').focus();
}
function start() { if (started)
    return; started = true; void audio.start(); render(); el('board').focus(); say('Pull the plunger back and let go.'); announce(); }
// Captured slings can suppress the next compatibility click on touch browsers.
// Commit button taps on pointerup and suppress only their duplicate touch click.
function bindButton(id, action) {
    const button = el(id);
    let tap = null, lastTouch = -1000;
    button.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse')
        lastTouch = -1000;
    else if (e.isPrimary)
        tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    button.addEventListener('pointercancel', () => { tap = null; });
    button.addEventListener('pointerup', e => { if (!tap || tap.id !== e.pointerId)
        return; const previous = tap; tap = null; if (Math.hypot(e.clientX - previous.x, e.clientY - previous.y) > 12 || button.disabled)
        return; e.preventDefault(); lastTouch = performance.now(); action(); });
    // WebKit can label the compatibility click as a mouse PointerEvent. A real
    // mouse press clears this marker; keyboard/assistive clicks have detail zero.
    button.addEventListener('click', e => { if (e.detail !== 0 && performance.now() - lastTouch < 700)
        return; action(); });
}
bindButton('open-leaderboard', openScores);
bindButton('open-top-scores', openScores);
bindButton('close-leaderboard', () => scoreDialog.close());
void activity.flush();
window.addEventListener('online', () => void activity.flush());
setInterval(() => void activity.flush(), 30000);
bindButton('tip-skip', closeLesson);
bindButton('tip-next', () => { if (phase === 'end' || lessonStep === 2)
    closeLesson();
else {
    lessonStep++;
    renderLesson();
} });
bindButton('replay-tips', () => { lessonClosed = false; lessonStep = 0; renderLesson(); });
// Keyboard pulls hold the plunger back until Enter lets go or Escape eases it.
function holdPull(value) { if (!interactive() || phase !== 'ready')
    return; aim = { power: Math.max(0, Math.min(100, Math.round(value))) }; beginClock(); held = true; charge = aim.power; if (audio.pull(charge))
    buzz(4); render(); announce(); say(`${aim.power}% power. Enter lets go.`); }
function easePull() { if (!held)
    return; audio.resetPull(); audio.effect('release'); haptics.cancel(); held = false; charge = 0; render(); say('Pull eased. No shot used.'); }
bindButton('restart', () => restart());
bindButton('sync-progress', () => void initializeScores());
bindButton('import-progress', () => account.importGuest());
setInterval(drawTimer, 250);
bindButton('refresh-scores', () => void initializeScores());
bindButton('remove-score', () => { void (async () => { const button = el('remove-score'); button.disabled = true; try {
    if (submission)
        await submission;
    await deleteMyScores();
    discardWin();
    currentWin = null;
    const ranking = document.getElementById('win-ranking');
    if (ranking)
        ranking.textContent = 'Your scores were removed.';
    await loadBoard();
    el('board-note').textContent = 'Your scores in all rooms were removed.';
}
catch (e) {
    el('board-note').textContent = e instanceof Error ? e.message : 'Scores could not be removed.';
}
finally {
    button.disabled = false;
} })(); });
el('launcher').addEventListener('pointerdown', e => {
    if (scoreDialog.open || phase !== 'ready' || round.outcome !== 'playing' || !e.isPrimary || e.button !== 0)
        return;
    e.preventDefault();
    if (!started)
        start();
    beginClock();
    audio.resetPull();
    held = false;
    drag = { id: e.pointerId, startY: e.clientY, dy: 0, previous: { ...aim } };
    phase = 'aiming';
    el('launcher').setPointerCapture(e.pointerId);
    render();
});
// Only the downward part of a pull counts; the first quarter cell is a deadzone.
function pulling() { return drag !== null && drag.dy >= geometry().cell * .25; }
function movePointer(e) { if (!drag || e.pointerId !== drag.id)
    return; drag.dy = e.clientY - drag.startY; const live = pulling(); aim = live ? { power: pullPower(drag.dy, geometry().cell) } : { ...drag.previous }; charge = live ? aim.power : 0; if (audio.pull(charge))
    buzz(4); render(); say(live ? `${aim.power}% power. Let go to launch.` : 'Pull a little farther back.'); }
el('launcher').addEventListener('pointermove', movePointer);
el('launcher').addEventListener('pointerup', e => { if (!drag || e.pointerId !== drag.id)
    return; movePointer(e); const { id, previous } = drag, commit = pulling(); drag = null; phase = 'ready'; if (el('launcher').hasPointerCapture(id))
    el('launcher').releasePointerCapture(id); if (commit)
    void launch('pull');
else {
    audio.resetPull();
    audio.effect('release');
    aim = previous;
    charge = 0;
    render();
    say('Pull canceled. No shot used.');
} });
el('launcher').addEventListener('pointercancel', cancelDrag);
el('launcher').addEventListener('lostpointercapture', () => { if (drag)
    cancelDrag(); });
window.addEventListener('keydown', e => { if (e.key !== 'Escape' || (!drag && !held))
    return; e.preventDefault(); if (drag)
    cancelDrag();
else
    easePull(); });
function gameKey(e) { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(e.key) || !interactive() || phase !== 'ready')
    return; e.preventDefault(); if (!started)
    start(); if (e.key.startsWith('Arrow'))
    holdPull(aim.power + { ArrowDown: 5, ArrowUp: -5, ArrowRight: 1, ArrowLeft: -1 }[e.key]);
else
    void launch(); }
for (const id of ['board', 'launcher'])
    el(id).addEventListener('keydown', gameKey);
function syncMusicButton() { const state = audio.diagnostics(); el('sound-start').textContent = state.playing ? '♫ Pause music' : audio.music && state.needsGesture ? '♫ Enable sound' : audio.music && state.starting ? '♫ Starting sound…' : '♫ Play music'; el('sound-start').setAttribute('aria-pressed', String(state.playing)); }
function hapticControls() { const button = el('haptics'); button.disabled = !haptics.available; button.textContent = haptics.available ? `Haptics ${haptics.enabled ? 'on' : 'off'}` : 'Haptics unavailable'; button.setAttribute('aria-pressed', String(haptics.available && haptics.enabled)); el('haptics-note').textContent = haptics.available ? 'Short taps on supported phones. Independent of sound.' : 'Vibration is not available in this browser.'; }
bindButton('haptics', () => haptics.toggle());
hapticControls();
function audioButtons() { for (const [id, value] of [['music', audio.music], ['effects', audio.effects]]) {
    el(id).textContent = `${id === 'music' ? 'Music' : 'Effects'} ${value ? 'on' : 'off'}`;
    el(id).setAttribute('aria-pressed', String(value));
} syncMusicButton(); }
bindButton('music', () => { audio.setMusic(!audio.music); audioButtons(); });
bindButton('effects', () => { audio.setEffects(!audio.effects); audioButtons(); });
bindButton('sound-start', () => { if (audio.music && audio.diagnostics().needsGesture)
    void audio.start();
else if (!audio.started) {
    audio.setMusic(true);
    void audio.start();
}
else
    audio.setMusic(!audio.music); audioButtons(); });
bindButton('enable-audio', () => void audio.start());
// Keep iOS unlock calls inside recognized gestures, including touch release after a captured pull.
for (const type of ['touchend', 'pointerup', 'click', 'keydown'])
    document.addEventListener(type, e => { if (e.isTrusted && !e.target?.closest?.('#sound-start,#music,#effects,#enable-audio'))
        audio.unlock(); }, { passive: true });
el('effects-volume').addEventListener('input', () => { const value = Number(el('effects-volume').value); audio.setEffectsVolume(value / 100); el('effects-volume-label').textContent = `${value}%`; });
el('volume').addEventListener('input', () => { const value = Number(el('volume').value); audio.setVolume(value / 100); el('volume-label').textContent = `${value}%`; });
window.addEventListener('resize', () => { if (drag)
    cancelDrag();
else
    drawField(); });
new ResizeObserver(drawField).observe(el('board'));
dress();
renderRooms();
renderWardrobe();
render();
void initializeScores();
const context = document.modelContext;
if (context) {
    const lifecycle = new AbortController();
    window.addEventListener('pagehide', () => lifecycle.abort(), { once: true });
    const register = (tool) => { try {
        void Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => { });
    }
    catch { } };
    register({ name: 'read_dotfall_round', description: 'Read the current Dotfall room, shot budget, board, plunger power, score, goals, flight, and actual audio playback state.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true }, execute: () => summary() });
    register({ name: 'launch_dotfall_shot', description: 'Launch in the current room at a plunger power through the visible controls’ physics. Requires a ready round. Marks this round assisted and ineligible for ranking; never submits a score.', inputSchema: { type: 'object', properties: { power: { type: 'number', minimum: 0, maximum: 100 } }, required: ['power'], additionalProperties: false }, annotations: { readOnlyHint: false }, async execute(input) { const a = input; if (!Number.isFinite(a?.power) || a.power < 0 || a.power > 100)
            throw new Error('Use power 0–100.'); if (scoreDialog.open || phase !== 'ready' || round.outcome !== 'playing')
            throw new Error('Wait for a ready round.'); aim = { power: a.power }; held = false; render(); if (!await launch('tool'))
            throw new Error('Shot unavailable.'); return summary(); } });
    register({ name: 'restart_dotfall_round', description: 'Restart the current Dotfall room, restoring its board, goals, queue, leftovers, and score.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: false }, execute: () => { restart(); return summary(); } });
}
