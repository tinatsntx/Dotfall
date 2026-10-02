import { COLORS, QUEUE, GOAL, SHOTS, newRound, takeShot, missShot, cloneBoard } from './engine.js';
import { ORIGIN, BUMPERS, pullAim, simulateShot } from './physics.js';
import { dotling, NAMES } from './dotling.js';
import { GameAudio } from './audio.js';
const el = (id) => document.getElementById(id);
let round = newRound(), visible = cloneBoard(round.board), aim = { angle: 78, power: 45 }, started = false, phase = 'ready', wave = 1, shownScore = 0, shownCollected = { ...round.collected }, epoch = 0, lastFlight = null;
let drag = null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const waits = new Map(), animations = new Set(), flights = new Set();
const audio = new GameAudio((message, needsGesture) => { el('audio-note').textContent = message; el('enable-audio').hidden = !needsGesture; const playing = audio.diagnostics().playing; el('equalizer').classList.toggle('playing', playing); syncMusicButton(); });
function delay(ms, token) { return new Promise(resolve => { const id = setTimeout(() => { waits.delete(id); resolve(token === epoch); }, reduced.matches ? 40 : ms); waits.set(id, resolve); }); }
function interactive() { return started && (phase === 'ready' || phase === 'aiming') && round.outcome === 'playing'; }
function say(message) { el('message').textContent = message; }
function summary() { return { phase, started, aim: { ...aim }, shotsUsed: round.shots, shotsRemaining: SHOTS - round.shots, score: shownScore, collected: { ...shownCollected }, outcome: round.outcome, board: visible.map(c => [...c]), reserveCursors: [...round.cursors], lastFlight: lastFlight ? { column: lastFlight.column === null ? null : lastFlight.column + 1, reason: lastFlight.reason, rebounds: lastFlight.rebounds } : null, audio: audio.diagnostics() }; }
function render(frame) {
    if (frame) {
        visible = cloneBoard(frame.board);
        shownScore = frame.score;
        shownCollected = { ...frame.collected };
        if (frame.wave)
            wave = frame.wave;
    }
    el('score').textContent = String(shownScore);
    el('shots').textContent = String(SHOTS - round.shots);
    el('multiplier').textContent = `×${wave}`;
    const clear = new Set(frame?.kind === 'clear' ? frame.cells.map(x => `${x.column}:${x.row}`) : []), landed = new Set(frame?.kind === 'placed' || frame?.kind === 'refill' ? frame.cells.map(x => `${x.column}:${x.row}`) : []);
    el('board').innerHTML = visible.flatMap((stack, c) => stack.map((color, r) => `<div class="piece ${clear.has(`${c}:${r}`) ? 'clearing' : landed.has(`${c}:${r}`) ? 'landing' : frame?.kind === 'gravity' ? 'falling' : ''}" style="left:${c * 100 / 7}%;top:${(7 - r) * 100 / 8}%" data-color="${color}" data-cell="${c}:${r}">${dotling(color, 0, clear.has(`${c}:${r}`))}</div>`)).join('');
    el('column-labels').innerHTML = Array.from({ length: 7 }, (_, c) => `<span>${c + 1}</span>`).join('');
    const current = QUEUE[round.shots];
    el('launcher').innerHTML = current && round.outcome === 'playing' && phase !== 'flight' ? dotling(current) : '';
    el('launcher').setAttribute('aria-label', current ? `${NAMES[current]}. Pull down and back, then release. Angle ${Math.round(aim.angle)} degrees. Power ${Math.round(aim.power)} percent.` : 'Round complete');
    el('launcher').setAttribute('aria-disabled', String(started && !interactive()));
    el('current-name').textContent = current && round.outcome === 'playing' ? NAMES[current] : '';
    el('next-pieces').innerHTML = round.outcome === 'playing' ? QUEUE.slice(round.shots + 1, round.shots + 3).split('').map(c => dotling(c)).join('') : '';
    el('goals').innerHTML = COLORS.map(c => `<div class="goal ${shownCollected[c] >= GOAL ? 'done' : ''}" aria-label="${NAMES[c]}: ${Math.max(0, GOAL - shownCollected[c])} remaining">${dotling(c, 0, shownCollected[c] >= GOAL)}<div class="goal-copy"><strong>${NAMES[c]}</strong><span>${shownCollected[c] >= GOAL ? 'Collected!' : 'still to collect'}</span><div class="goal-progress"><i style="width:${Math.min(100, shownCollected[c] / GOAL * 100)}%"></i></div></div><span class="goal-count">${shownCollected[c] >= GOAL ? '✓' : Math.max(0, GOAL - shownCollected[c])}</span></div>`).join('');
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
    el('bumpers').innerHTML = BUMPERS.map((b, i) => `<div class="bumper bumper-${i}" style="left:${x + (b.x - b.r) * cell}px;top:${y + (b.y - b.r) * cell}px;width:${b.r * 2 * cell}px;height:${b.r * 2 * cell}px"><span>${i ? '✦' : '✧'}</span></div>`).join('');
}
async function flight(color, shot, token) {
    if (reduced.matches)
        return delay(40, token);
    const box = el('board').getBoundingClientRect(), size = box.width / 7, node = document.createElement('div');
    node.className = 'flying';
    node.style.width = `${size}px`;
    node.style.height = `${size}px`;
    node.innerHTML = dotling(color);
    document.body.append(node);
    flights.add(node);
    const keys = shot.path.filter((_, i) => i % 3 === 0 || i === shot.path.length - 1).map(p => ({ transform: `translate(${box.left + (p.x - .5) * size}px,${box.top + (p.y - .5) * size}px) rotate(${p.t * 90}deg)`, offset: p.t / shot.impact.t }));
    const animation = node.animate(keys, { duration: Math.max(380, shot.impact.t * 650), easing: 'linear', fill: 'forwards' });
    animations.add(animation);
    if (shot.rebounds) {
        el('arena').classList.add('rebounding');
        audio.effect('rebound');
    }
    try {
        await animation.finished;
    }
    catch { }
    finally {
        animations.delete(animation);
        flights.delete(node);
        node.remove();
        el('arena').classList.remove('rebounding');
    }
    return token === epoch;
}
async function launch() {
    if (!started || phase !== 'ready' || round.outcome !== 'playing')
        return false;
    const shot = simulateShot(round.board, aim), color = QUEUE[round.shots], turn = shot.column === null ? null : takeShot(round, shot.column), next = turn?.state ?? missShot(round);
    if (!next)
        return false;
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
        say(shot.reason === 'full' ? 'That stack is full. Shot spent.' : 'Miss! Try a different angle or more power.');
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
function announce() { el('accessible-status').textContent = `${phase === 'end' ? (round.outcome === 'won' ? 'You did it!' : 'Try again.') : 'Ready.'} Score ${shownScore}. ${SHOTS - round.shots} shots remaining. ${COLORS.map(c => `${NAMES[c]} ${Math.max(0, GOAL - shownCollected[c])} remaining`).join('. ')} Angle ${Math.round(aim.angle)} degrees. Power ${Math.round(aim.power)} percent.`; }
function showEnd() { const won = round.outcome === 'won'; audio.effect(won ? 'won' : 'lost'); const panel = el('end-panel'); panel.hidden = false; panel.innerHTML = `<div class="end-cast">${COLORS.map(c => dotling(c, 0, won)).join('')}</div><h2>${won ? 'You did it!' : 'One more round?'}</h2><p>${won ? 'All four colors collected.' : round.shots >= SHOTS ? 'Out of shots. Try a different angle.' : 'The board is full. Give it another sling.'}</p><p>Final score <strong>${round.score}</strong> · ${SHOTS - round.shots} shots left</p><button id="play-again" class="primary">Play again</button>`; bindButton('play-again', () => restart(true)); el('play-again').focus(); }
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
    round = newRound();
    visible = cloneBoard(round.board);
    shownCollected = { ...round.collected };
    shownScore = 0;
    wave = 1;
    aim = { angle: 78, power: 45 };
    lastFlight = null;
    phase = 'ready';
    if (forcePlay)
        started = true;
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
render();
const context = document.modelContext;
if (context) {
    const lifecycle = new AbortController();
    window.addEventListener('pagehide', () => lifecycle.abort(), { once: true });
    const register = (tool) => { try {
        void Promise.resolve(context.registerTool(tool, { signal: lifecycle.signal })).catch(() => { });
    }
    catch { } };
    register({ name: 'read_dotfall_round', description: 'Read the Dotfall board, aim, score, goals, flight, and actual audio playback state.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true }, execute: () => summary() });
    register({ name: 'launch_dotfall_shot', description: 'Launch with angle and power through the same physical simulation as the visible controls. Requires Play and a ready round.', inputSchema: { type: 'object', properties: { angle: { type: 'number', minimum: 15, maximum: 165 }, power: { type: 'number', minimum: 0, maximum: 100 } }, required: ['angle', 'power'], additionalProperties: false }, annotations: { readOnlyHint: false }, async execute(input) { const a = input; if (!Number.isFinite(a?.angle) || !Number.isFinite(a?.power) || a.angle < 15 || a.angle > 165 || a.power < 0 || a.power > 100)
            throw new Error('Use angle 15–165 degrees and power 0–100.'); if (!started || phase !== 'ready' || round.outcome !== 'playing')
            throw new Error('Press Play and wait for a ready round.'); aim = { angle: a.angle, power: a.power }; render(); if (!await launch())
            throw new Error('Shot unavailable.'); return summary(); } });
    register({ name: 'restart_dotfall_round', description: 'Restart Dotfall, restoring the board, goals, queue, reserves, and score.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: false }, execute: () => { restart(); return summary(); } });
}
