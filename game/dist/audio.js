import { synthEffect } from './effects.js';
// Original arrangement: "Little Orbit", 16 bars / 64 beats, 104 BPM.
// Fixed note data, browser-native synthesis, independent of puzzle rules.
export const BPM = 104, BARS = 16, BEATS = 64, LOOP_SECONDS = BEATS * 60 / BPM;
export const MELODY = [
    [[0, 76, .75], [1, 79, .5], [1.75, 83, .75], [3, 79, .5]],
    [[.5, 74, .5], [1.25, 76, .75], [2.5, 79, .5], [3.25, 76, .5]],
    [[0, 72, .5], [.75, 76, .75], [2, 79, .5], [3, 76, .75]],
    [[0, 71, .5], [1, 72, .75], [2.25, 76, .5]],
    [[.5, 69, .75], [1.5, 72, .5], [2.25, 76, .75], [3.25, 72, .5]],
    [[0, 74, .5], [.75, 72, .5], [1.5, 69, .75], [3, 67, .5]],
    [[0, 71, .75], [1, 74, .5], [2, 79, .75]],
    [[.5, 76, .5], [1.25, 74, .75], [2.5, 71, .5], [3.25, 74, .5]],
    [[0, 76, .5], [.75, 79, .5], [1.5, 83, .75], [2.75, 86, .5], [3.5, 83, .25]],
    [[.5, 79, .75], [1.5, 76, .5], [2.5, 74, .5], [3.25, 76, .5]],
    [[0, 72, .75], [1.25, 76, .5], [2, 81, .75], [3.25, 79, .5]],
    [[.25, 76, .75], [1.5, 72, .5], [2.5, 71, .75]],
    [[0, 69, .5], [1, 72, .5], [1.75, 76, .75], [3, 79, .5]],
    [[.5, 77, .5], [1.25, 76, .5], [2, 72, .5], [3, 69, .75]],
    [[0, 71, .5], [.75, 74, .75], [2, 79, .5], [3, 76, .5]],
    [[0, 74, .5], [.75, 71, .5], [1.75, 67, .75], [3, 74, .35], [3.5, 71, .25]]
];
const HARMONY = [[48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 55, 59]];
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);
function tone(ctx, destination, midi, start, duration, level, type = 'sine', attack = .015, detune = 0) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq(midi);
    osc.detune.value = detune;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(level, start + attack);
    g.gain.exponentialRampToValueAtTime(.00001, start + duration);
    osc.connect(g);
    g.connect(destination);
    osc.start(start);
    osc.stop(start + duration + .025);
}
export async function renderMusic() {
    const sampleRate = 44100, length = Math.round(LOOP_SECONDS * sampleRate), duration = length / sampleRate, beat = duration / BEATS;
    const ctx = new OfflineAudioContext(2, length + sampleRate * 3, sampleRate);
    const mix = ctx.createGain();
    mix.gain.value = 1.8;
    mix.connect(ctx.destination);
    const lead = ctx.createGain();
    lead.connect(mix);
    const echo = ctx.createDelay(1), echoGain = ctx.createGain();
    echo.delayTime.value = beat * .75;
    echoGain.gain.value = .16;
    lead.connect(echo);
    echo.connect(echoGain);
    echoGain.connect(mix);
    const pad = ctx.createBiquadFilter();
    pad.type = 'lowpass';
    pad.frequency.value = 1400;
    pad.Q.value = .5;
    pad.connect(mix);
    let seed = 17321;
    const noise = ctx.createBuffer(1, sampleRate, sampleRate);
    const ns = noise.getChannelData(0);
    for (let i = 0; i < ns.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        ns[i] = (seed / 4294967296) * 2 - 1;
    }
    const noiseHit = (at, duration, gain, cutoff) => {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noise;
        f.type = 'highpass';
        f.frequency.value = cutoff;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(gain, at + .003);
        g.gain.exponentialRampToValueAtTime(.00001, at + duration);
        s.connect(f);
        f.connect(g);
        g.connect(mix);
        s.start(at);
        s.stop(at + duration + .01);
    };
    const kick = (at) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(130, at); o.frequency.exponentialRampToValueAtTime(47, at + .15); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.19, at + .005); g.gain.exponentialRampToValueAtTime(.00001, at + .24); o.connect(g); g.connect(mix); o.start(at); o.stop(at + .26); };
    for (let bar = 0; bar < BARS; bar++) {
        const base = bar * 4 * beat, chord = HARMONY[Math.floor((bar % 8) / 2)];
        if (bar % 2 === 0)
            for (const midi of chord) {
                tone(ctx, pad, midi + 12, base, beat * 8 + .35, .032, 'triangle', .2, -5);
                tone(ctx, pad, midi + 12, base, beat * 8 + .35, .017, 'sine', .22, 5);
            }
        for (const [offset, midi, len] of MELODY[bar]) {
            const start = base + offset * beat, d = beat * (len + .55);
            tone(ctx, lead, midi, start, d, .13, 'sine', .009);
            tone(ctx, lead, midi + 12, start, d * .55, .029, 'sine', .006);
            tone(ctx, lead, midi + 19, start, d * .33, .013, 'sine', .004);
        }
        for (const [offset, midi] of [[0, chord[0] + 12], [1.5, chord[0] + 12], [2, chord[0] + 19], [3.25, chord[0] + 12]]) {
            tone(ctx, mix, midi, base + offset * beat, beat * .65, .105, 'sine', .025);
            tone(ctx, pad, midi, base + offset * beat, beat * .5, .019, 'triangle', .02);
        }
        kick(base);
        kick(base + 2 * beat);
        for (const offset of [1, 3]) {
            noiseHit(base + offset * beat, .13, .042, 1300);
            tone(ctx, mix, 50, base + offset * beat, .12, .028, 'sine', .003);
        }
        for (let eighth = 0; eighth < 8; eighth++)
            noiseHit(base + eighth * .5 * beat, .055, eighth % 2 ? .018 : .011, 6500);
        if (bar === 7 || bar === 15)
            for (const offset of [3.25, 3.5, 3.75])
                noiseHit(base + offset * beat, .065, .023, bar === 7 ? 2400 : 3200);
    }
    const rendered = await ctx.startRendering(), loop = new AudioBuffer({ length, numberOfChannels: 2, sampleRate });
    for (let c = 0; c < 2; c++) {
        const from = rendered.getChannelData(c), to = loop.getChannelData(c);
        to.set(from.subarray(0, length));
        // Wrap decay and delay tails into the start: a periodic arrangement, no cut reverb.
        for (let i = length; i < from.length; i++)
            to[i - length] += from[i];
    }
    return loop;
}
export class GameAudio {
    status;
    context = null;
    musicGain = null;
    effectGain = null;
    mediaSource = null;
    track;
    routed = false;
    playing = false;
    monitor = null;
    attempt = 0;
    requestedAt = 0;
    failed = false;
    reported = '';
    contextMoving = false;
    mediaMoving = false;
    previousContext = 0;
    previousMedia = 0;
    contextAdvancedAt = 0;
    mediaAdvancedAt = 0;
    voices = new Set();
    pullStep = 0;
    pullAt = -1;
    effectCount = 0;
    lastEffect = null;
    music = true;
    effects = true;
    volume = .25;
    effectsVolume = .7;
    started = false;
    constructor(status) {
        this.status = status;
        this.track = document.getElementById('music-track');
        this.track.loop = true;
        this.track.volume = this.volume;
        this.track.addEventListener('playing', () => { this.playing = true; this.report(); });
        this.track.addEventListener('pause', () => { this.playing = false; this.report(); });
        this.track.addEventListener('waiting', () => { this.playing = false; this.report(); });
        this.track.addEventListener('timeupdate', () => this.checkProgress());
        this.track.addEventListener('error', () => { this.failed = true; this.report(); });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.attempt++;
                this.contextMoving = false;
                this.mediaMoving = false;
                this.cancelEffects();
                this.track.pause();
                void this.context?.suspend().catch(() => { });
            }
            else if (this.started && (this.music || this.effects))
                void this.start();
        });
        window.addEventListener('pagehide', () => { if (this.monitor)
            clearInterval(this.monitor); this.monitor = null; });
        window.addEventListener('pageshow', () => { if (this.started)
            this.watch(); });
    }
    musicLevel() { return this.music ? Math.pow(this.volume, .6) * .6 : 0; }
    watch() { if (!this.monitor)
        this.monitor = setInterval(() => this.checkProgress(), 250); }
    checkProgress() {
        const now = performance.now(), context = this.context?.currentTime ?? 0, media = this.track.currentTime;
        if (context > this.previousContext + .001) {
            this.contextMoving = true;
            this.contextAdvancedAt = now;
        }
        else if (now - this.contextAdvancedAt > 1250)
            this.contextMoving = false;
        if (Math.abs(media - this.previousMedia) > .001 && !this.track.paused) {
            this.mediaMoving = true;
            this.mediaAdvancedAt = now;
        }
        else if (now - this.mediaAdvancedAt > 1250)
            this.mediaMoving = false;
        this.previousContext = context;
        this.previousMedia = media;
        this.report();
    }
    health() {
        const contextReady = this.context === null || (this.context.state === 'running' && this.contextMoving);
        const playing = this.music && this.playing && !this.track.paused && this.mediaMoving && contextReady && !document.hidden;
        const waiting = this.started && !document.hidden && ((this.music && this.volume > 0 && !playing) || (this.effects && this.effectsVolume > 0 && this.context !== null && !contextReady));
        const needsGesture = waiting && (this.failed || performance.now() - this.requestedAt >= 1500);
        return { playing, contextReady, needsGesture, starting: waiting && !needsGesture };
    }
    // Retry in the actual release/click/key gesture; a press-down request may stay suspended on iOS.
    unlock() { if (this.started && !document.hidden && (this.music || this.effects)) {
        const h = this.health();
        if (!h.contextReady || (this.music && !h.playing))
            void this.start();
    } }
    async start() {
        if (document.hidden)
            return;
        const recheck = !this.started || this.failed || this.health().needsGesture;
        this.started = true;
        const token = ++this.attempt;
        if (recheck) {
            this.failed = false;
            this.requestedAt = performance.now();
            this.contextMoving = false;
            this.mediaMoving = false;
            this.previousContext = this.context?.currentTime ?? 0;
            this.previousMedia = this.track.currentTime;
            this.contextAdvancedAt = this.mediaAdvancedAt = this.requestedAt;
        }
        this.watch();
        if (!this.music && !this.effects) {
            this.report();
            return;
        }
        try {
            // Use the playback category where supported, rather than iOS's silent-switch ambient category.
            try {
                const session = navigator.audioSession;
                if (session && session.type !== 'playback')
                    session.type = 'playback';
            }
            catch { }
            if (!this.context) {
                const AudioCtor = window.AudioContext || window.webkitAudioContext;
                if (AudioCtor) {
                    this.context = new AudioCtor();
                    this.context.addEventListener('statechange', () => this.report());
                    this.musicGain = this.context.createGain();
                    this.effectGain = this.context.createGain();
                    this.musicGain.gain.value = this.musicLevel();
                    this.effectGain.gain.value = this.effects ? this.effectsVolume * .85 : 0;
                    const limiter = this.context.createDynamicsCompressor();
                    limiter.threshold.value = -10;
                    limiter.knee.value = 12;
                    limiter.ratio.value = 4;
                    limiter.attack.value = .003;
                    limiter.release.value = .12;
                    this.musicGain.connect(limiter);
                    this.effectGain.connect(limiter);
                    limiter.connect(this.context.destination);
                    this.mediaSource = this.context.createMediaElementSource(this.track);
                    this.mediaSource.connect(this.musicGain);
                    this.track.volume = 1;
                    this.routed = true;
                }
            }
            // Both requests happen inside the click/tap gesture, before any await.
            const resume = this.context?.resume() ?? Promise.resolve();
            const play = this.music && !document.hidden ? this.track.play() : Promise.resolve();
            if (this.context) {
                const prime = this.context.createBufferSource();
                prime.buffer = this.context.createBuffer(1, 1, this.context.sampleRate);
                prime.connect(this.effectGain);
                prime.addEventListener('ended', () => prime.disconnect(), { once: true });
                prime.start();
            }
            this.report();
            await Promise.all([resume, play]);
            if (token === this.attempt)
                this.checkProgress();
        }
        catch {
            if (token === this.attempt) {
                this.failed = true;
                this.report();
            }
        }
    }
    report() {
        const h = this.health(), message = h.needsGesture ? 'Sound needs a tap. Press Enable audio to start it.' : h.starting ? 'Starting sound…' : this.music ? (h.playing ? 'Music playing · Little Orbit' : 'Music ready · starts with your first pull') : 'Music off';
        const key = message + '/' + h.needsGesture;
        if (key !== this.reported) {
            this.reported = key;
            this.status(message, h.needsGesture);
        }
    }
    setMusic(on) { this.music = on; if (!on) {
        this.attempt++;
        this.failed = false;
        this.track.pause();
        this.updateGain();
        this.report();
    }
    else {
        this.updateGain();
        if (this.started)
            void this.start();
    } }
    setEffects(on) { this.effects = on; if (!on)
        this.cancelEffects(); if (this.context && this.effectGain)
        this.effectGain.gain.setTargetAtTime(on ? this.effectsVolume * .85 : 0, this.context.currentTime, .01); if (on && this.started)
        void this.start(); }
    updateGain() { if (this.context && this.musicGain) {
        this.musicGain.gain.cancelScheduledValues(this.context.currentTime);
        this.musicGain.gain.setTargetAtTime(this.musicLevel(), this.context.currentTime, .025);
    } if (!this.routed)
        this.track.volume = this.volume; }
    setVolume(volume) { this.volume = volume; this.updateGain(); }
    setEffectsVolume(volume) { this.effectsVolume = Math.max(0, Math.min(1, volume)); if (this.context && this.effectGain)
        this.effectGain.gain.setTargetAtTime(this.effects ? this.effectsVolume * .85 : 0, this.context.currentTime, .01); if (!this.effectsVolume)
        this.cancelEffects(); }
    pull(power) { const step = Math.floor(power / 8), now = this.context?.currentTime ?? 0; if (step === this.pullStep)
        return false; this.pullStep = step; if (power > 0 && now - this.pullAt >= .05) {
        this.pullAt = now;
        this.effect('pull', power);
        return true;
    } return false; }
    resetPull() { this.pullStep = 0; this.pullAt = -1; }
    cancelEffects() { for (const voice of this.voices)
        try {
            voice.stop();
        }
        catch { } this.voices.clear(); this.resetPull(); if (this.context && this.musicGain) {
        this.musicGain.gain.cancelScheduledValues(this.context.currentTime);
        this.updateGain();
    } }
    effect(kind, value = 1) {
        if (!this.effects || !this.effectsVolume || !this.context || this.context.state !== 'running' || document.hidden || this.voices.size > 80)
            return;
        const ctx = this.context;
        this.effectCount++;
        this.lastEffect = kind;
        if (!['pull', 'rail', 'refill', 'release'].includes(kind)) {
            this.musicGain?.gain.cancelScheduledValues(ctx.currentTime);
            this.musicGain?.gain.setTargetAtTime(this.musicLevel() * .28, ctx.currentTime, .015);
            this.musicGain?.gain.setTargetAtTime(this.musicLevel(), ctx.currentTime + (kind === 'won' ? 1 : kind === 'finale' ? .55 : .3), .13);
        }
        synthEffect(ctx, this.effectGain, kind, value, voice => { this.voices.add(voice); voice.addEventListener('ended', () => this.voices.delete(voice), { once: true }); });
    }
    diagnostics() { const h = this.health(); return { contexts: this.context ? 1 : 0, loops: h.playing ? 1 : 0, state: this.context?.state ?? 'media-only', music: this.music, effects: this.effects, volume: this.volume, effectsVolume: this.effectsVolume, effectCount: this.effectCount, lastEffect: this.lastEffect, activeEffects: this.voices.size, bufferSeconds: Number.isFinite(this.track.duration) ? this.track.duration : 0, playing: h.playing, starting: h.starting, needsGesture: h.needsGesture, contextReady: h.contextReady, currentTime: this.track.currentTime, routed: this.routed, outputGain: this.musicGain?.gain.value ?? this.track.volume }; }
}
