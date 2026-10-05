const fxNoise = new WeakMap();
const fxPitch = (note) => 440 * 2 ** ((note - 69) / 12);
// Short original arcade Foley: layered attacks, pitch sweeps and tuned resonances.
// Every voice has a finite envelope and disconnects after its tail, including on cancel.
export function synthEffect(ctx, out, kind, value = 1, track = () => { }) {
    const at = ctx.currentTime + .004;
    const voice = (source, nodes, start, duration, level, attack = .004) => {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(level, start + attack);
        gain.gain.exponentialRampToValueAtTime(.00001, start + duration);
        let previous = source;
        for (const node of nodes) {
            previous.connect(node);
            previous = node;
        }
        previous.connect(gain);
        gain.connect(out);
        source.addEventListener('ended', () => { source.disconnect(); for (const node of nodes)
            node.disconnect(); gain.disconnect(); }, { once: true });
        track(source);
        source.start(start);
        source.stop(start + duration + .015);
    };
    const ping = (hz, offset, duration, level, type = 'sine', end = hz) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(hz, at + offset);
        o.frequency.exponentialRampToValueAtTime(Math.max(20, end), at + offset + duration);
        voice(o, [], at + offset, duration, level);
    };
    const air = (offset, duration, level, cutoff, type = 'bandpass') => {
        let buffer = fxNoise.get(ctx);
        if (!buffer) {
            buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const samples = buffer.getChannelData(0);
            let seed = 0xD07FA11;
            for (let i = 0; i < samples.length; i++) {
                seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
                samples[i] = seed / 2147483648 - 1;
            }
            fxNoise.set(ctx, buffer);
        }
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
        s.buffer = buffer;
        f.type = type;
        f.frequency.value = cutoff;
        f.Q.value = .7;
        voice(s, [f], at + offset, duration, level);
    };
    const bell = (note, offset, duration, level) => { const hz = fxPitch(note); ping(hz, offset, duration, level); ping(hz * 2.76, offset, duration * .38, level * .22); };
    const power = Math.max(0, Math.min(100, value)) / 100;
    switch (kind) {
        case 'pull':
            air(0, .025, .09, 1800);
            ping(280 + power * 600, 0, .05, .08, 'triangle', 210 + power * 500);
            break;
        case 'release':
            ping(310, 0, .16, .13, 'triangle', 95);
            air(0, .08, .06, 1000);
            break;
        case 'launch':
            ping(220 + power * 130, 0, .24, .3, 'triangle', 65);
            ping(640 + power * 350, 0, .12, .16, 'sine', 150);
            air(.012, .21, .22 + power * .06, 1800 + power * 1400);
            break;
        case 'land':
            ping(230, 0, .14, .27, 'sine', 100);
            ping(780, .008, .09, .09, 'triangle', 500);
            air(0, .035, .12, 1400);
            break;
        case 'rebound': {
            const hz = 660 + Math.max(0, Math.min(4, value)) * 110;
            air(0, .035, .2, 2600);
            ping(145, 0, .11, .24, 'sine', 70);
            ping(hz, 0, .34, .28);
            ping(hz * 1.49, 0, .2, .13);
            ping(hz * 2.7, 0, .12, .055);
            break;
        }
        case 'rail':
            air(0, .026, .16, 2200);
            ping(440, 0, .075, .12, 'triangle', 200);
            break;
        case 'ring':
            bell(88, 0, .42, .26);
            bell(95, .065, .38, .19);
            break;
        case 'cascade':
        case 'finale': {
            const scale = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93], base = Math.min(6, Math.max(0, Math.round(value) - 1));
            for (let i = 0; i < (kind === 'finale' ? 5 : 3); i++)
                bell(scale[Math.min(base + i, scale.length - 1)], i * .055, kind === 'finale' ? .48 : .28, .22 - i * .015);
            ping(110, 0, .16, .15, 'sine', 55);
            air(0, .045, .09, 3200);
            break;
        }
        case 'unlock':
            air(0, .025, .18, 1700);
            bell(76, 0, .19, .18);
            bell(83, .07, .22, .21);
            break;
        case 'refill':
            for (let i = 0; i < 3; i++)
                ping(380 + i * 85, i * .035, .065, .065, 'sine', 200 + i * 50);
            break;
        case 'won':
            for (const [i, note] of [72, 76, 79, 84].entries())
                bell(note, i * .105, .52, .26);
            for (const note of [72, 76, 79])
                ping(fxPitch(note), .39, .68, .075, 'triangle');
            bell(96, .48, .65, .13);
            air(.39, .13, .075, 6000, 'highpass');
            break;
        case 'lost':
            for (const [i, note] of [67, 64, 60].entries())
                ping(fxPitch(note), i * .13, .28, .18, 'triangle', fxPitch(note - 2));
            ping(90, .3, .28, .14, 'sine', 48);
            break;
        case 'miss':
            air(0, .085, .18, 1200);
            ping(170, 0, .18, .19, 'triangle', 75);
            ping(95, .09, .14, .1, 'sine', 50);
            break;
        case 'overtime':
            bell(69, 0, .25, .16);
            bell(64, .16, .3, .15);
            break;
    }
}
