import { RULES_VERSION } from './gameplay.js';
export const ACTIVITY_KEY = 'dotfall.round-activity.v1.';
export const getActivity = async (roomId) => {
    const r = await fetch(`/api/activity?room=${encodeURIComponent(roomId)}&version=${encodeURIComponent(RULES_VERSION)}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!r.ok)
        throw Error('Activity unavailable.');
    return r.json();
};
export class RoundActivity {
    storage;
    changed;
    send;
    queue = [];
    sending = null;
    constructor(storage, changed = () => { }, send = async (data) => {
        const r = await fetch('/api/activity', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), credentials: 'same-origin', signal: AbortSignal.timeout(5000), keepalive: true });
        if (!r.ok)
            throw Error('Activity unavailable.');
    }) {
        this.storage = storage;
        this.changed = changed;
        this.send = send;
        this.restore();
    }
    start(room, firstShot) {
        const event = { start: { action: 'start', id: `${Date.now()}.${crypto.randomUUID()}`, roomId: room.id, rulesVersion: RULES_VERSION, firstShot: { ...firstShot }, ...(room.endless ? { seed: room.endless.seed } : {}) } };
        this.enqueue(event);
        return event;
    }
    complete(event, shots) { this.enqueue({ ...event, shots: shots.map(shot => ({ ...shot })) }); }
    restore() {
        try {
            if (this.storage)
                for (let i = 0; i < this.storage.length; i++) {
                    const key = this.storage.key(i);
                    if (!key?.startsWith(ACTIVITY_KEY))
                        continue;
                    const raw = this.storage.getItem(key);
                    if (!raw || raw.length > 20000)
                        continue;
                    let event;
                    try {
                        event = JSON.parse(raw);
                    }
                    catch {
                        continue;
                    }
                    if (event?.start?.action !== 'start' || typeof event.start.id !== 'string' || key !== ACTIVITY_KEY + event.start.id)
                        continue;
                    if (Number(event.start.id.slice(0, 13)) < Date.now() - 7 * 86400000) {
                        this.storage.removeItem(key);
                        i--;
                        continue;
                    }
                    const old = this.queue.find(e => e.start.id === event.start.id);
                    if (!old)
                        this.queue.push(event);
                    else if (event.shots && !old.shots)
                        this.queue = this.queue.map(e => e === old ? event : e);
                }
        }
        catch { }
    }
    remove(event) {
        this.queue = this.queue.filter(e => e !== event);
        // Never erase a completion another tab added while this start was in flight.
        try {
            const key = ACTIVITY_KEY + event.start.id;
            if (this.storage?.getItem(key) === JSON.stringify(event))
                this.storage.removeItem(key);
        }
        catch { }
    }
    enqueue(event) {
        this.restore();
        this.queue = this.queue.filter(e => e.start.id !== event.start.id);
        this.queue.push(event);
        try {
            this.storage?.setItem(ACTIVITY_KEY + event.start.id, JSON.stringify(event));
        }
        catch { }
        this.queue.sort((a, b) => Number(a.start.id.slice(0, 13)) - Number(b.start.id.slice(0, 13)));
        while (this.queue.length > 20)
            this.remove(this.queue[0]);
        void this.flush();
    }
    flush() {
        if (this.sending)
            return this.sending;
        this.sending = (async () => {
            this.restore();
            const attempted = new Set();
            for (let event = this.queue.find(e => !attempted.has(JSON.stringify(e))); event; this.restore(), event = this.queue.find(e => !attempted.has(JSON.stringify(e)))) {
                attempted.add(JSON.stringify(event));
                if (Number(event.start.id.slice(0, 13)) < Date.now() - 7 * 86400000) {
                    this.remove(event);
                    continue;
                }
                try {
                    await this.send(event.start);
                    if (event.shots)
                        await this.send({ action: 'complete', id: event.start.id, shots: event.shots });
                }
                catch {
                    continue;
                }
                // A completion may replace a start while its request is in flight.
                this.remove(event);
                this.changed();
            }
        })().finally(() => { this.sending = null; });
        return this.sending;
    }
}
