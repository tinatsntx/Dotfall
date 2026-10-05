import { roomById } from './daily.js';
import { newRound } from './engine.js';
import { fireShot, validAim, RULES_VERSION } from './gameplay.js';
import { timeTarget } from './timer.js';
const result = (row) => ({ id: row.id, elapsedMs: row.elapsed_ms, valid: Boolean(row.valid), finished: Boolean(row.finished) });
export async function updateClock(db, email, input) {
    const d = input;
    if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.id !== 'string' || !/^[a-f0-9-]{36}$/.test(d.id))
        throw Error('Invalid clock request.');
    const now = Date.now();
    if (d.action === 'start') {
        if (Object.keys(d).sort().join(',') !== 'action,id,roomId')
            throw Error('Invalid clock request.');
        const room = roomById(d.roomId);
        if (!room || timeTarget(room) === null)
            throw Error('Unknown timed room.');
        await db.batch([db.prepare('DELETE FROM play_clocks WHERE created_at<?').bind(now - 3600000), db.prepare('INSERT INTO play_clocks (id,email,room_id,rules_version,shots,elapsed_ms,active_at,paused_at,resume_by,created_at,valid,finished) VALUES (?,?,?,?,?,0,?,0,0,?,1,0) ON CONFLICT(id) DO NOTHING').bind(d.id, email ?? '', room.id, RULES_VERSION, '[]', now, now)]);
    }
    const row = await db.prepare('SELECT * FROM play_clocks WHERE id=?').bind(d.id).first();
    if (!row || row.rules_version !== RULES_VERSION || now - row.created_at > 3600000 || (row.email && row.email !== email))
        throw Error('Clock unavailable. Start another round.');
    if (d.action === 'start') {
        if (d.roomId !== row.room_id)
            throw Error('Clock belongs to another room.');
        return result(row);
    }
    const room = roomById(row.room_id);
    let shots = JSON.parse(row.shots);
    if (d.action === 'pause') {
        if (Object.keys(d).sort().join(',') !== 'action,id,power,sequence' || !validAim({ power: d.power }) || !Number.isInteger(d.sequence))
            throw Error('Invalid clock request.');
        if (d.sequence === shots.length && shots.at(-1)?.power === d.power && row.paused_at)
            return result(row);
        if (!row.active_at || row.finished || d.sequence !== shots.length + 1)
            throw Error('Clock sequence changed. Retry the round.');
        let state = newRound(room);
        for (const shot of shots) {
            const fired = fireShot(state, room, shot);
            if (!fired)
                throw Error('Invalid shot sequence.');
            state = fired.state;
        }
        const fired = fireShot(state, room, { power: d.power });
        if (!fired)
            throw Error('Invalid shot sequence.');
        // Only actual animation intervals may be excluded. A small network/background grace is bounded.
        const animation = Math.max(380, fired.shot.impact.t * 650) + (fired.turn?.frames.reduce((sum, f) => sum + (f.kind === 'placed' ? 130 : f.kind === 'clear' ? 900 : f.kind === 'gravity' ? 220 : 260), 0) ?? 450);
        shots = [...shots, { power: d.power }];
        const elapsed = row.elapsed_ms + Math.max(0, now - row.active_at);
        const changed = await db.prepare('UPDATE play_clocks SET shots=?,elapsed_ms=?,active_at=0,paused_at=?,resume_by=?,finished=? WHERE id=? AND shots=? AND active_at=?').bind(JSON.stringify(shots), elapsed, now, now + animation + 10000, Number(fired.state.outcome !== 'playing'), row.id, row.shots, row.active_at).run();
        if (changed.meta?.changes !== 1)
            throw Error('Clock sequence changed. Retry.');
        return result({ ...row, shots: JSON.stringify(shots), elapsed_ms: elapsed, active_at: 0, paused_at: now, finished: Number(fired.state.outcome !== 'playing') });
    }
    if (d.action === 'resume') {
        if (Object.keys(d).sort().join(',') !== 'action,id,sequence' || d.sequence !== shots.length || row.finished)
            throw Error('Invalid clock request.');
        if (row.active_at)
            return result(row);
        const valid = row.valid && now <= row.resume_by ? 1 : 0;
        await db.prepare('UPDATE play_clocks SET active_at=?,paused_at=0,valid=? WHERE id=? AND shots=? AND active_at=0').bind(now, valid, row.id, row.shots).run();
        return result({ ...row, active_at: now, valid });
    }
    throw Error('Unknown clock action.');
}
export async function verifiedTime(db, email, record) {
    if (!record.clockId)
        return null;
    const row = await db.prepare('SELECT * FROM play_clocks WHERE id=?').bind(record.clockId).first();
    if (!row || !row.valid || !row.finished || row.active_at || Date.now() - row.created_at > 3600000 || row.room_id !== record.roomId || row.rules_version !== record.rulesVersion || row.shots !== JSON.stringify(record.shots) || (row.email && row.email !== email))
        return null;
    // Anonymous rounds carry a random capability and may be claimed once after sign-in.
    if (!row.email) {
        await db.prepare("UPDATE play_clocks SET email=? WHERE id=? AND email='' ").bind(email, row.id).run();
        const owner = await db.prepare('SELECT email FROM play_clocks WHERE id=?').bind(row.id).first();
        if (owner?.email !== email)
            return null;
    }
    return row.elapsed_ms;
}
