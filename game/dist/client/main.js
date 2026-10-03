import { COLORS, newRound, cloneBoard } from './engine.js';
import { ORIGIN, pullAim } from './physics.js';
import { fireShot, RULES_VERSION } from './gameplay.js';
import { ROOMS, earnedStars } from './rooms.js';
import { readProgress, saveWin, unlocked } from './progress.js';
import { getSession, getBoard, submitWin, deleteMyScores, rememberWin, pendingWin, forgetWin } from './leaderboard-client.js';
import { dotling, NAMES } from './dotling.js';
import { GameAudio } from './audio.js';
const el = (id) => document.getElementById(id);
let progress = { stars: {}, best: {} };
try {
    progress = readProgress(localStorage);
}
catch { }
let room = ROOMS[0];
let assisted = false, shotRecord = [], session = null, currentWin = null, boardLoad = 0, submission = null, activeRecord = null;
let round = newRound(room), visible = cloneBoard(round.board), aim = { angle: 78, power: 45 }, started = false, phase = 'ready', wave = 1, shownScore = 0, shownCollected = { ...round.collected }, epoch = 0, lastFlight = null;
let drag = null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const waits = new Map(), animations = new Set(), flights = new Set();
const audio = new GameAudio((message, needsGesture) => { el('audio-note').textContent = message; el('enable-audio').hidden = !needsGesture; const playing = audio.diagnostics().playing; el('equalizer').classList.toggle('playing', playing); syncMusicButton(); });
function delay(ms, token) { return new Promise(resolve => { const id = setTimeout(() => { waits.delete(id); resolve(token === epoch); }, reduced.matches ? 40 : ms); waits.set(id, resolve); }); }
function interactive() { return started && (phase === 'ready' || phase === 'aiming') && round.outcome === 'playing'; }
function say(message) { el('message').textContent = message; }
function summary() { return { room: { id: room.id, name: room.name, shotBudget: room.shots, goals: { ...room.goals } }, rulesVersion: RULES_VERSION, assisted, phase, started, aim: { ...aim }, shotsUsed: round.shots, shotsRemaining: room.shots - round.shots, score: shownScore, collected: { ...shownCollected }, outcome: round.outcome, board: visible.map(c => [...c]), reserveCursors: [...round.cursors], lastFlight: lastFlight ? { column: lastFlight.column === null ? null : lastFlight.column + 1, reason: lastFlight.reason, rebounds: lastFlight.rebounds, bumperHits: lastFlight.collisions.filter(c => c.target === 'bumper').length } : null, audio: audio.diagnostics() }; }
function showBoard(data) {
    const body = el('leaderboard-body');
    body.replaceChildren();
    for (const entry of data.top) {
        const tr = document.createElement('tr');
        for (const value of [entry.rank, entry.name, entry.score, entry.shotsLeft]) {
            const td = document.createElement('td');
            td.textContent = String(value);
            tr.append(td);
        }
        body.append(tr);
    }
    el('board-note').textContent = data.top.length ? '' : 'No verified wins yet. Yours could be first.';
}
async function loadBoard() { const token = ++boardLoad, id = room.id; el('leaderboard-room').textContent = room.name; el('leaderboard-body').replaceChildren(); el('board-note').textContent = 'Loading scores…'; try {
    const data = await getBoard(id);
    if (token === boardLoad)
        showBoard(data);
}
catch (e) {
    if (token === boardLoad)
        el('board-note').textContent = e instanceof Error ? e.message : 'Leaderboard unavailable. You can still play.';
} }
function rankLine(data) { const best = data.personal; return best ? `${data.newBest ? 'New best!' : 'Your best ' + best.bestScore + ' ·'} #${best.rank} of ${best.total}` : 'Win verified.'; }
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
    currentWin ??= { roomId: room.id, rulesVersion: RULES_VERSION, assisted: false, shots: shotRecord.map(a => ({ ...a })) };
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
        const record = storedWin();
        if (phase === 'end' && round.outcome === 'won' && !assisted && currentWin)
            rankWin();
        else if (session.signedIn && record)
            await saveRecord(record);
    }
    catch {
        session = null;
    }
    void loadBoard();
}
function renderRooms() { el('room-picker').innerHTML = ROOMS.map((r, i) => `<button id="room-${r.id}" class="room-button" aria-pressed="${r === room}" ${unlocked(progress, i) ? '' : 'disabled'} aria-label="Room ${i + 1}, ${r.name}, ${progress.stars[r.id] ?? 0} stars${unlocked(progress, i) ? '' : ', locked'}"><span>${i + 1}</span><span>${'★'.repeat(progress.stars[r.id] ?? 0) || '☆'}</span></button>`).join(''); for (const r of ROOMS)
    bindButton(`room-${r.id}`, () => { room = r; restart(); }); }
function render(frame) {
    if (frame) {
        visible = cloneBoard(frame.board);
        shownScore = frame.score;
        shownCollected = { ...frame.collected };
        if (frame.wave)
            wave = frame.wave;
    }
    el('score').textContent = String(shownScore);
    el('shots').textContent = String(room.shots - round.shots);
    el('multiplier').textContent = `×${wave}`;
    el('room-name').textContent = room.name.toUpperCase();
    el('goal-help').textContent = `Collect ${COLORS.filter(c => room.goals[c]).map(c => `${room.goals[c]} ${NAMES[c]}`).join(', ')} in ${room.shots} shots. Connect 4 in a straight line.`;
    el('star-help').textContent = `★ Clear · ★★ ${room.stars.shotsLeft} shots left · ★★★ ${room.stars.score} points`;
    const clear = new Set(frame?.kind === 'clear' ? frame.cells.map(x => `${x.column}:${x.row}`) : []), landed = new Set(frame?.kind === 'placed' || frame?.kind === 'refill' ? frame.cells.map(x => `${x.column}:${x.row}`) : []);
    el('board').innerHTML = visible.flatMap((stack, c) => stack.map((color, r) => `<div class="piece ${clear.has(`${c}:${r}`) ? 'clearing' : landed.has(`${c}:${r}`) ? 'landing' : frame?.kind === 'gravity' ? 'falling' : ''}" style="left:${c * 100 / 7}%;top:${(7 - r) * 100 / 8}%" data-color="${color}" data-cell="${c}:${r}">${dotling(color, 0, clear.has(`${c}:${r}`))}</div>`)).join('');
    el('column-labels').innerHTML = Array.from({ length: 7 }, (_, c) => `<span>${c + 1}</span>`).join('');
    const current = room.queue[round.shots];
    el('launcher').innerHTML = current && round.outcome === 'playing' && phase !== 'flight' ? dotling(current) : '';
    el('launcher').setAttribute('aria-label', current ? `${NAMES[current]}. Pull down and back, then release. Angle ${Math.round(aim.angle)} degrees. Power ${Math.round(aim.power)} percent.` : 'Round complete');
    el('launcher').setAttribute('aria-disabled', String(started && !interactive()));
    el('current-name').textContent = current && round.outcome === 'playing' ? NAMES[current] : '';
    el('next-pieces').innerHTML = round.outcome === 'playing' ? room.queue.slice(round.shots + 1, round.shots + 3).split('').map(c => dotling(c)).join('') : '';
    el('goals').innerHTML = COLORS.filter(c => room.goals[c]).map(c => { const goal = room.goals[c], done = shownCollected[c] >= goal; return `<div class="goal ${done ? 'done' : ''}" aria-label="${NAMES[c]}: ${Math.max(0, goal - shownCollected[c])} remaining">${dotling(c, 0, done)}<div class="goal-copy"><strong>${NAMES[c]}</strong><span>${done ? 'Collected!' : 'still to collect'}</span><div class="goal-progress"><i style="width:${Math.min(100, shownCollected[c] / goal * 100)}%"></i></div></div><span class="goal-count">${done ? '✓' : Math.max(0, goal - shownCollected[c])}</span></div>`; }).join('');
    el('goal-strip').innerHTML = COLORS.filter(c => room.goals[c]).map(c => { const left = Math.max(0, room.goals[c] - shownCollected[c]); return `<div class="mini-goal ${left ? '' : 'done'}" aria-label="${NAMES[c]}: ${left} remaining">${dotling(c, 0, !left)}<b>${left || '✓'}</b></div>`; }).join('');
    el('angle-label').textContent = `${Math.round(aim.angle)}°`;
    el('power-label').textContent = `${Math.round(aim.power)}%`;
    el('angle').value = String(aim.angle);
    el('strength').value = String(aim.power);
    const locked = started && !interactive();
    for (const id of ['launch', 'angle', 'strength'])
        el(id).disabled = locked;
    el('launch').textContent = started ? (phase === 'flight' || phase === 'resolving' ? 'In flight…' : 'Launch') : 'Play';
    el('board').setAttribute('aria-busy', String(phase === 'flight' || phase === 'resolving'));
    drawField();
}
function geometry() { const board = el('board').getBoundingClientRect(), arena = el('arena').getBoundingClientRect(), cell = board.width / 7; return { board, arena, cell, x: board.left - arena.left, y: board.top - arena.top }; }
function drawField() {
    const { arena, cell, x, y } = geometry();
    if (!cell)
        return;
    const ax = x + ORIGIN.x * cell, ay = y + ORIGIN.y * cell, dx = drag?.dx ?? 0, dy = drag?.dy ?? 0, dist = Math.hypot(dx, dy), scale = dist ? Math.min(dist, cell * 1.6) / dist : 0;
    const lx = ax + dx * scale, ly = ay + dy * scale;
    const launcher = el('launcher');
    launcher.style.width = `${cell * 1.13}px`;
    launcher.style.height = `${cell * 1.13}px`;
    launcher.style.left = `${lx - cell * .565}px`;
    launcher.style.top = `${ly - cell * .565}px`;
    launcher.style.transform = drag ? `rotate(${-dx * .08}deg) scale(1.06,.94)` : '';
    const anchor = el('sling-anchor');
    anchor.style.left = `${ax - cell * .39}px`;
    anchor.style.top = `${ay + cell * .2}px`;
    anchor.style.width = `${cell * .78}px`;
    anchor.style.height = `${cell * .7}px`;
    const bands = el('sling-bands');
    bands.setAttribute('viewBox', `0 0 ${arena.width} ${arena.height}`);
    bands.innerHTML = `<path d="M ${ax - cell * .31} ${ay + cell * .25} L ${lx} ${ly + cell * .12} L ${ax + cell * .31} ${ay + cell * .25}"/>`;
    const rails = el('field-rails');
    rails.setAttribute('viewBox', `0 0 ${arena.width} ${arena.height}`);
    rails.innerHTML = `<path class="rail-shadow" d="M ${x + .24 * cell} ${y - 2.8 * cell} L ${x + .24 * cell} ${y - .18 * cell} M ${x + 6.76 * cell} ${y - 2.8 * cell} L ${x + 6.76 * cell} ${y - .18 * cell} M ${x + .6 * cell} ${y - 3.4 * cell} L ${x + 6.4 * cell} ${y - 3.4 * cell}"/><path class="rail" d="M ${x + .24 * cell} ${y - 2.8 * cell} L ${x + .24 * cell} ${y - .18 * cell} M ${x + 6.76 * cell} ${y - 2.8 * cell} L ${x + 6.76 * cell} ${y - .18 * cell} M ${x + .6 * cell} ${y - 3.4 * cell} L ${x + 6.4 * cell} ${y - 3.4 * cell}"/>`;
    const trace = el('shot-trace');
    trace.setAttribute('viewBox', `0 0 ${arena.width} ${arena.height}`);
    trace.innerHTML = lastFlight && phase !== 'flight' ? `<path d="${lastFlight.path.map((p, i) => `${i ? 'L' : 'M'} ${x + p.x * cell} ${y + p.y * cell}`).join(' ')}"/>` : '';
    el('bumpers').innerHTML = room.bumpers.map((b, i) => `<div class="bumper bumper-${i}" style="left:${x + (b.x - b.r) * cell}px;top:${y + (b.y - b.r) * cell}px;width:${b.r * 2 * cell}px;height:${b.r * 2 * cell}px"><span>${i ? '✦' : '✧'}</span></div>`).join('');
}
async function flight(color, shot, token) {
    const box = el('board').getBoundingClientRect(), size = box.width / 7, node = document.createElement('div');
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
    const hits = shot.collisions.filter(hit => hit.target === 'bumper');
    let cursor = 0, running = true, request = 0;
    const impact = () => {
        const time = Number(animation.currentTime ?? 0) / duration * shot.impact.t;
        while (cursor < hits.length && hits[cursor].t <= time && token === epoch) {
            const hit = hits[cursor++], bumper = el('bumpers').children[hit.bumper];
            audio.effect('rebound');
            if (bumper) {
                bumper.dataset.hit = String(hit.t);
                const pulse = bumper.animate(reduced.matches ? [{ filter: 'brightness(1.35)' }, { filter: 'none' }] : [{ filter: 'brightness(1.35)', transform: 'scale(1.12)' }, { filter: 'none', transform: 'none' }], { duration: reduced.matches ? 80 : 220 });
                animations.add(pulse);
                void pulse.finished.catch(() => { }).finally(() => animations.delete(pulse));
            }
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
    }
    return token === epoch;
}
async function launch(source = 'human') {
    if (!started || phase !== 'ready' || round.outcome !== 'playing')
        return false;
    const result = fireShot(round, room, aim);
    if (!result)
        return false;
    const { shot, turn, state: next } = result, color = room.queue[round.shots];
    if (source === 'tool')
        assisted = true;
    shotRecord.push({ ...aim });
    const token = epoch;
    lastFlight = shot;
    phase = 'flight';
    round = next;
    say(`${NAMES[color]} is on the way…`);
    audio.effect('launch');
    render();
    if (!await flight(color, shot, token))
        return false;
    phase = 'resolving';
    if (turn) {
        audio.effect('land');
        for (const frame of turn.frames) {
            if (token !== epoch)
                return false;
            if (frame.kind === 'clear') {
                audio.effect('cascade', frame.wave);
                say(`${frame.cells.length} connected · cascade ×${frame.wave}`);
                el('score-pop').textContent = `+${frame.cells.length * 10 * frame.wave}`;
                el('score-pop').hidden = false;
            }
            else if (frame.kind === 'refill')
                say('A few friends join the board…');
            render(frame);
            if (!await delay(frame.kind === 'placed' ? 130 : frame.kind === 'clear' ? 380 : frame.kind === 'gravity' ? 220 : 260, token))
                return false;
            el('score-pop').hidden = true;
        }
    }
    else {
        say(shot.reason === 'full' ? 'That stack is full. Shot spent.' : shot.impact.x < 0 ? 'Miss! Sailed past the left rail. Ease the pull or change your angle.' : shot.impact.x > 7 ? 'Miss! Sailed past the right rail. Ease the pull or change your angle.' : 'Miss! Try a gentler pull or a different angle.');
        if (!await delay(450, token))
            return false;
    }
    visible = cloneBoard(round.board);
    shownScore = round.score;
    shownCollected = { ...round.collected };
    wave = 1;
    phase = round.outcome === 'playing' ? 'ready' : 'end';
    render();
    if (phase === 'end')
        showEnd();
    else if (turn)
        say(turn.frames.some(f => f.kind === 'clear') ? 'Nice cascade. Find your next angle.' : `${shot.rebounds ? `${shot.rebounds} rebound${shot.rebounds === 1 ? '' : 's'} · ` : ''}Landed in column ${shot.column + 1}.`);
    announce();
    return true;
}
function announce() { el('accessible-status').textContent = `${room.name}. ${phase === 'end' ? (round.outcome === 'won' ? 'You did it!' : 'Try again.') : 'Ready.'} Score ${shownScore}. ${room.shots - round.shots} shots remaining. ${COLORS.filter(c => room.goals[c]).map(c => `${NAMES[c]} ${Math.max(0, room.goals[c] - shownCollected[c])} remaining`).join('. ')} Angle ${Math.round(aim.angle)} degrees. Power ${Math.round(aim.power)} percent.`; }
function showEnd() { const won = round.outcome === 'won'; let saved = true; if (won) {
    try {
        saved = saveWin(localStorage, progress, room, round);
    }
    catch {
        saved = saveWin({ setItem() { throw Error('Storage unavailable'); } }, progress, room, round);
    }
    renderRooms();
} audio.effect(won ? 'won' : 'lost'); const panel = el('end-panel'), next = ROOMS[ROOMS.indexOf(room) + 1]; panel.hidden = false; panel.innerHTML = `<div class="end-cast">${COLORS.map(c => dotling(c, 0, won)).join('')}</div><h2>${won ? 'You did it!' : 'One more round?'}</h2><p>${won ? 'Room goals collected.' : round.shots >= room.shots ? 'Out of shots. Try a different angle.' : 'The board is full. Give it another sling.'}</p>${won ? `<p class="win-stars" aria-label="${earnedStars(room, round)} stars">${'★'.repeat(earnedStars(room, round))}${'☆'.repeat(3 - earnedStars(room, round))}</p>` : ''}<p>Final score <strong>${round.score}</strong> · ${room.shots - round.shots} shots left</p>${won ? '<div id="win-ranking" class="win-ranking" role="status"></div>' : ''}${saved ? '' : '<p>Progress could not be saved in this browser.</p>'}<div class="end-actions">${won && next ? '<button id="next-room" class="primary">Next room</button>' : ''}<button id="play-again" class="primary">${won ? 'Play again' : 'Try again'}</button></div>`; bindButton('play-again', () => restart(true)); if (won && next)
    bindButton('next-room', () => { room = next; restart(true); }); if (won)
    rankWin(); el(won && next ? 'next-room' : 'play-again').focus(); }
function cancelDrag() { if (!drag)
    return; const { id, previous } = drag; drag = null; aim = previous; if (phase === 'aiming')
    phase = 'ready'; if (el('launcher').hasPointerCapture(id))
    el('launcher').releasePointerCapture(id); render(); say('Aim canceled. No shot used.'); }
function restart(forcePlay = false) {
    epoch++;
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
    aim = { angle: 78, power: 45 };
    lastFlight = null;
    phase = 'ready';
    assisted = false;
    shotRecord = [];
    currentWin = null;
    if (forcePlay)
        started = true;
    renderRooms();
    void loadBoard();
    el('end-panel').hidden = true;
    el('end-panel').innerHTML = '';
    el('score-pop').hidden = true;
    say('Pull down and back. Your aim matters.');
    render();
    announce();
    if (started)
        el('board').focus();
}
function start() { if (started)
    return; started = true; void audio.start(); render(); el('board').focus(); say('Pull the dot down and back, then release.'); announce(); }
// Captured slings can suppress the next compatibility click on touch browsers.
// Commit button taps on pointerup and suppress only their duplicate touch click.
function bindButton(id, action) {
    const button = el(id);
    let tap = null, lastTouch = -1000;
    button.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && e.isPrimary)
        tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    button.addEventListener('pointercancel', () => { tap = null; });
    button.addEventListener('pointerup', e => { if (!tap || tap.id !== e.pointerId)
        return; const previous = tap; tap = null; if (Math.hypot(e.clientX - previous.x, e.clientY - previous.y) > 12 || button.disabled)
        return; e.preventDefault(); lastTouch = performance.now(); action(); });
    button.addEventListener('click', e => { const touchClick = !(e instanceof PointerEvent) || e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents; if (e.detail !== 0 && touchClick && performance.now() - lastTouch < 700)
        return; action(); });
}
bindButton('launch', () => { if (!started)
    start();
else
    void launch(); });
bindButton('restart', () => restart());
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
    if (phase !== 'ready' || round.outcome !== 'playing' || !e.isPrimary || e.button !== 0)
        return;
    e.preventDefault();
    if (!started)
        start();
    el('launcher').focus();
    const box = el('launcher').getBoundingClientRect();
    drag = { id: e.pointerId, anchorX: box.left + box.width / 2, anchorY: box.top + box.height / 2, distance: 0, dx: 0, dy: 0, previous: { ...aim } };
    phase = 'aiming';
    el('launcher').setPointerCapture(e.pointerId);
    render();
});
function movePointer(e) { if (!drag || e.pointerId !== drag.id)
    return; drag.dx = e.clientX - drag.anchorX; drag.dy = e.clientY - drag.anchorY; drag.distance = Math.hypot(drag.dx, drag.dy); aim = pullAim(drag.dx, drag.dy, el('board').getBoundingClientRect().width); render(); say(drag.distance < 12 ? 'Pull a little farther to sling.' : `${Math.round(aim.angle)}° · ${Math.round(aim.power)}% power. Release to launch.`); }
el('launcher').addEventListener('pointermove', movePointer);
el('launcher').addEventListener('pointerup', e => { if (!drag || e.pointerId !== drag.id)
    return; movePointer(e); const { id, previous } = drag, commit = drag.distance >= 12; drag = null; phase = 'ready'; if (el('launcher').hasPointerCapture(id))
    el('launcher').releasePointerCapture(id); if (commit)
    void launch();
else {
    aim = previous;
    render();
    say('Aim canceled. No shot used.');
} });
el('launcher').addEventListener('pointercancel', cancelDrag);
el('launcher').addEventListener('lostpointercapture', () => { if (drag)
    cancelDrag(); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && drag) {
    e.preventDefault();
    cancelDrag();
} });
function gameKey(e) { if (!interactive() || phase !== 'ready' || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(e.key))
    return; e.preventDefault(); if (e.key.startsWith('Arrow')) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        aim.angle = Math.max(15, Math.min(165, aim.angle + (e.key === 'ArrowLeft' ? 2 : -2)));
    else
        aim.power = Math.max(0, Math.min(100, aim.power + (e.key === 'ArrowUp' ? 3 : -3)));
    render();
    announce();
}
else
    void launch(); }
for (const id of ['board', 'launcher', 'launch'])
    el(id).addEventListener('keydown', gameKey);
for (const [id, key] of [['angle', 'angle'], ['strength', 'power']])
    el(id).addEventListener('input', () => { if (phase === 'ready') {
        aim[key] = Number(el(id).value);
        render();
        announce();
    } });
function syncMusicButton() { const on = audio.started && audio.music; el('sound-start').textContent = on ? '♫ Pause music' : '♫ Play music'; el('sound-start').setAttribute('aria-pressed', String(on)); }
function audioButtons() { for (const [id, value] of [['music', audio.music], ['effects', audio.effects]]) {
    el(id).textContent = `${id === 'music' ? 'Music' : 'Effects'} ${value ? 'on' : 'off'}`;
    el(id).setAttribute('aria-pressed', String(value));
} syncMusicButton(); }
bindButton('music', () => { audio.setMusic(!audio.music); audioButtons(); });
bindButton('effects', () => { audio.setEffects(!audio.effects); audioButtons(); });
bindButton('sound-start', () => { if (!audio.started) {
    audio.setMusic(true);
    void audio.start();
}
else
    audio.setMusic(!audio.music); audioButtons(); });
bindButton('enable-audio', () => void audio.start());
el('volume').addEventListener('input', () => { const value = Number(el('volume').value); audio.setVolume(value / 100); el('volume-label').textContent = `${value}%`; });
window.addEventListener('resize', () => { if (drag)
    cancelDrag();
else
    drawField(); });
new ResizeObserver(drawField).observe(el('board'));
renderRooms();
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
    register({ name: 'read_dotfall_round', description: 'Read the current Dotfall room, shot budget, board, aim, score, goals, flight, and actual audio playback state.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true }, execute: () => summary() });
    register({ name: 'launch_dotfall_shot', description: 'Launch in the current room with angle and power through the visible controls’ physics. Requires Play and a ready round. Marks this round assisted and ineligible for ranking; never submits a score.', inputSchema: { type: 'object', properties: { angle: { type: 'number', minimum: 15, maximum: 165 }, power: { type: 'number', minimum: 0, maximum: 100 } }, required: ['angle', 'power'], additionalProperties: false }, annotations: { readOnlyHint: false }, async execute(input) { const a = input; if (!Number.isFinite(a?.angle) || !Number.isFinite(a?.power) || a.angle < 15 || a.angle > 165 || a.power < 0 || a.power > 100)
            throw new Error('Use angle 15–165 degrees and power 0–100.'); if (!started || phase !== 'ready' || round.outcome !== 'playing')
            throw new Error('Press Play and wait for a ready round.'); aim = { angle: a.angle, power: a.power }; render(); if (!await launch('tool'))
            throw new Error('Shot unavailable.'); return summary(); } });
    register({ name: 'restart_dotfall_round', description: 'Restart the current Dotfall room, restoring its board, goals, queue, leftovers, and score.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: false }, execute: () => { restart(); return summary(); } });
}
