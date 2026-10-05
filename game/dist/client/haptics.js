export class GameHaptics {
    changed;
    reduced;
    enabled = true;
    available = typeof navigator.vibrate === 'function';
    constructor(changed, reduced) {
        this.changed = changed;
        this.reduced = reduced;
        try {
            const setting = localStorage.getItem('dotfall.haptics.v1');
            this.enabled = setting === null ? !reduced.matches : setting === 'on';
        }
        catch {
            this.enabled = !reduced.matches;
        }
        document.addEventListener('visibilitychange', () => { if (document.hidden)
            this.cancel(); });
    }
    pulse(pattern) {
        if (!this.available || !this.enabled || document.hidden)
            return;
        try {
            if (!navigator.vibrate(pattern)) {
                this.available = false;
                this.changed();
            }
        }
        catch {
            this.available = false;
            this.changed();
        }
    }
    cancel() { if (this.available)
        try {
            navigator.vibrate(0);
        }
        catch { } }
    toggle() { this.enabled = !this.enabled; try {
        localStorage.setItem('dotfall.haptics.v1', this.enabled ? 'on' : 'off');
    }
    catch { } if (this.enabled)
        this.pulse(12);
    else
        this.cancel(); this.changed(); }
}
