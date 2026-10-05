import { emptyProgress, readProgress, PROGRESS_KEY, lifetimeStars } from './progress.js';
import { mergeProgress } from './account.js';
import { getProfile, putProfile } from './leaderboard-client.js';
import { ROOMS } from './rooms.js';
import { dailyDate } from './daily.js';
import { formatTime } from './timer.js';
export class AccountUI {
    hooks;
    identity = null;
    key = PROGRESS_KEY;
    history = [];
    note = '';
    saving = null;
    again = false;
    member = false;
    constructor(hooks) {
        this.hooks = hooks;
    }
    dirty = false;
    storage = { setItem: (_key, value) => { this.dirty = true; localStorage.setItem(this.key + '.dirty', '1'); localStorage.setItem(this.key, value); } };
    cache() { try {
        localStorage.setItem(this.key, JSON.stringify(this.hooks.get()));
    }
    catch { } }
    apply(data) { this.hooks.set(mergeProgress(data.progress, this.hooks.get())); this.history = data.history; this.cache(); this.hooks.changed(); this.render(); }
    render() {
        const node = (id) => document.getElementById(id);
        node('signin').hidden = this.member;
        node('sync-progress').hidden = !this.member;
        node('personal-history').hidden = !this.member;
        node('account-note').textContent = this.member ? (this.note || 'Cloud saves, recent results, and member cosmetics are available.') : 'Play freely. Sign in for cloud saves, history, and extra cosmetics.';
        let guest = emptyProgress();
        try {
            guest = readProgress(localStorage);
        }
        catch { }
        node('import-progress').hidden = !this.member || !(lifetimeStars(guest) || guest.endless);
        const list = node('history-list');
        list.replaceChildren();
        for (const h of this.history) {
            const item = document.createElement('li'), name = ROOMS.find(r => r.id === h.roomId)?.name ?? (dailyDate(h.roomId) ? `Daily ${dailyDate(h.roomId)}` : 'Endless');
            item.textContent = `${name} · ${h.score} points${h.stars ? ` · ${h.stars}★` : ''} · ${new Date(h.endedAt).toLocaleDateString()}${h.elapsedMs !== null && h.elapsedMs >= 0 ? ` · ${formatTime(h.elapsedMs)} aiming` : ''} · ${h.ranked ? 'ranked' : 'personal result'}`;
            list.append(item);
        }
        if (!this.history.length) {
            const item = document.createElement('li');
            item.textContent = 'Finish a room or an Endless run to start your history.';
            list.append(item);
        }
    }
    async initialize(session) {
        this.member = Boolean(session?.signedIn);
        if (!session?.signedIn || !session.accountKey) {
            if (this.identity) {
                this.identity = null;
                this.key = PROGRESS_KEY;
                try {
                    this.hooks.set(readProgress(localStorage));
                }
                catch {
                    this.hooks.set(emptyProgress());
                }
                this.history = [];
            }
            this.hooks.changed();
            this.render();
            return;
        }
        const identity = session.accountKey;
        if (identity !== this.identity) {
            this.identity = identity;
            this.key = 'dotfall.account.v1.' + identity;
            try {
                this.dirty = localStorage.getItem(this.key + '.dirty') === '1';
                this.hooks.set(readProgress({ getItem: () => localStorage.getItem(this.key) }));
            }
            catch {
                this.hooks.set(emptyProgress());
            }
            this.history = [];
        }
        this.note = 'Loading your cloud save…';
        this.hooks.changed();
        this.render();
        try {
            const data = await getProfile();
            if (identity !== this.identity)
                return;
            if (!this.dirty)
                this.hooks.get().wear = { ...data.progress.wear };
            this.note = 'Cloud save loaded.';
            this.apply(data);
            await this.sync();
        }
        catch {
            this.note = 'Cloud save unavailable. Using this account’s device cache; retry to sync.';
            this.hooks.changed();
            this.render();
        }
    }
    async sync() {
        this.cache();
        if (!this.member || !this.identity)
            return;
        this.dirty = true;
        try {
            localStorage.setItem(this.key + '.dirty', '1');
        }
        catch { }
        if (this.saving) {
            this.again = true;
            return this.saving;
        }
        const identity = this.identity;
        this.note = 'Saving your progress…';
        this.render();
        this.saving = (async () => { try {
            do {
                this.again = false;
                const data = await putProfile(this.hooks.get());
                if (identity !== this.identity)
                    return;
                this.note = this.again ? 'Saving your progress…' : 'Progress saved. Your stars and wardrobe follow you across devices.';
                this.apply(data);
            } while (this.again);
            this.dirty = false;
            try {
                localStorage.removeItem(this.key + '.dirty');
            }
            catch { }
        }
        catch {
            if (identity === this.identity) {
                this.note = 'Cloud save unavailable. Your progress is kept on this device; retry to sync it.';
                this.render();
            }
        }
        finally {
            this.saving = null;
        } })();
        return this.saving;
    }
    importGuest() { if (!this.member)
        return; try {
        this.hooks.set(mergeProgress(this.hooks.get(), readProgress(localStorage)));
        this.cache();
        this.hooks.changed();
        void this.sync();
    }
    catch { } }
}
