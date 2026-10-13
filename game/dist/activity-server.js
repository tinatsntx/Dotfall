import { roomById, endlessRoom, validSeed } from './daily.js';
import { newRound } from './engine.js';
import { fireShot, validAim, RULES_VERSION } from './gameplay.js';
// A round capability, not a visitor identifier. Receipts expire; aggregate counts remain.
const RECEIPT_MS = 7 * 86400000;
const keys = (d) => Object.keys(d).sort().join(',');
export async function readActivity(db, roomId) {
    const row = await db.prepare('SELECT starts,completions,tracking_since FROM round_activity WHERE room_id=? AND rules_version=?').bind(roomId, RULES_VERSION).first();
    return { roomId, rulesVersion: RULES_VERSION, starts: row?.starts ?? 0, completions: row?.completions ?? 0, trackingSince: row?.tracking_since ?? null };
}
export async function recordActivity(db, input) {
    const d = input, now = Date.now();
    if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.id !== 'string' || !/^\d{13}\.[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(d.id))
        throw Error('Invalid round activity.');
    // The timestamp is part of the capability so a retry cannot change its expiry.
    const issued = Number(d.id.slice(0, 13));
    if (issued > now + 300000 || issued < now - RECEIPT_MS)
        throw Error('Round activity expired.');
    const idHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(d.id))), b => b.toString(16).padStart(2, '0')).join('');
    if (d.action === 'start') {
        const endless = d.roomId === 'endless';
        if (keys(d) !== (endless ? 'action,firstShot,id,roomId,rulesVersion,seed' : 'action,firstShot,id,roomId,rulesVersion') || d.rulesVersion !== RULES_VERSION || !validAim(d.firstShot))
            throw Error('Invalid round activity.');
        const room = endless ? (validSeed(d.seed) ? endlessRoom(d.seed) : null) : roomById(d.roomId);
        if (!room || !fireShot(newRound(room), room, d.firstShot))
            throw Error('Invalid first shot.');
        const seed = room.endless?.seed ?? -1, power = d.firstShot.power;
        // D1 batch is atomic. changes() binds the increment to the preceding receipt insert.
        await db.batch([
            db.prepare('DELETE FROM round_receipts WHERE expires_at<?').bind(now),
            db.prepare('INSERT INTO round_receipts (id_hash,room_id,rules_version,seed,first_power,completed,expires_at) VALUES (?,?,?,?,?,0,?) ON CONFLICT(id_hash) DO NOTHING').bind(idHash, room.id, RULES_VERSION, seed, power, issued + RECEIPT_MS),
            db.prepare('INSERT INTO round_activity (room_id,rules_version,starts,completions,tracking_since) SELECT ?,?,1,0,? WHERE changes()=1 ON CONFLICT(room_id,rules_version) DO UPDATE SET starts=round_activity.starts+1').bind(room.id, RULES_VERSION, now)
        ]);
        const row = await db.prepare('SELECT * FROM round_receipts WHERE id_hash=?').bind(idHash).first();
        if (!row || row.room_id !== room.id || row.rules_version !== RULES_VERSION || row.seed !== seed || row.first_power !== power)
            throw Error('Round activity does not match.');
    }
    else if (d.action === 'complete') {
        if (keys(d) !== 'action,id,shots')
            throw Error('Invalid round activity.');
        const row = await db.prepare('SELECT * FROM round_receipts WHERE id_hash=?').bind(idHash).first();
        if (!row || row.rules_version !== RULES_VERSION)
            throw Error('Start this round before completing it.');
        const room = row.room_id === 'endless' ? endlessRoom(row.seed) : roomById(row.room_id);
        if (!room || !Array.isArray(d.shots) || !d.shots.length || d.shots.length > room.shots || !d.shots.every(validAim) || d.shots[0].power !== row.first_power)
            throw Error('Invalid round shots.');
        let state = newRound(room);
        for (const aim of d.shots) {
            const shot = fireShot(state, room, aim);
            if (!shot)
                throw Error('Invalid round shots.');
            state = shot.state;
        }
        if (state.outcome === 'playing')
            throw Error('This round is unfinished.');
        await db.batch([
            db.prepare('UPDATE round_receipts SET completed=1 WHERE id_hash=? AND completed=0').bind(idHash),
            db.prepare('UPDATE round_activity SET completions=completions+1 WHERE room_id=? AND rules_version=? AND changes()=1').bind(row.room_id, RULES_VERSION)
        ]);
    }
    else
        throw Error('Unknown round activity action.');
    return { recorded: true };
}
