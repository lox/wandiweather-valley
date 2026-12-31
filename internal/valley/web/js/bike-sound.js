import { DT, rearSpeed } from './downhill.js';
import { clamp, lerp, smoothstep } from './maths.js';
import { gain, settle, voice } from './sound-voice.js';

const CIRCUMFERENCE = 2 * Math.PI * 0.37;
const HUB_SECONDS = 0.25; // one turn at four revolutions per second

// Render one turn of the ratchet or chainring. The pawls strike a little
// harder on one side. A fixed resonance in the mix colours each click even
// as the interval between teeth changes on the audio clock.
function teeth(ctx, count, seconds) {
  const buffer = ctx.createBuffer(1, Math.round(seconds * ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < count; i++) {
    const start = Math.floor(data.length * (i + 0.02 * Math.random()) / count);
    const force = 0.65 + 0.18 * Math.sin(i * 2 * Math.PI / count) + 0.17 * Math.random();
    for (let j = 0; j < ctx.sampleRate * 0.005; j++) {
      const t = j / ctx.sampleRate;
      data[start + j] = force * Math.exp(-t * 1150) * (2 * Math.random() - 1);
    }
  }
  return buffer;
}

// Knobs rumble over hardpack underneath short, randomly spaced bursts of grit.
// The skid uses a different stretch of this texture through a brighter filter.
function dirt(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const decay = Math.exp(-180 / ctx.sampleRate), smooth = Math.exp(-900 / ctx.sampleRate);
  let rumble = 0, grit = 0;
  for (let i = 0; i < data.length; i++) {
    if (Math.random() < 140 / ctx.sampleRate) grit = Math.random() ** 2;
    const noise = Math.random() * 2 - 1;
    rumble = smooth * rumble + (1 - smooth) * noise;
    data[i] = 2.7 * rumble + (0.06 + 0.5 * grit) * noise;
    grit *= decay;
  }
  return buffer;
}

// Tyre compression drops in pitch as the casing relaxes. A twig snaps
// in two short bursts, timber rings hollow and stone gives a harder clack.
function knock(ctx, kind) {
  const stick = kind === 'stick', log = kind === 'log';
  const seconds = stick ? 0.067 : log ? 0.18 : 0.12;
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate, noise = 2 * Math.random() - 1;
    const tyre = Math.sin(2 * Math.PI * (96 * t + 0.68 * (1 - Math.exp(-125 * t))));
    if (stick) {
      const crack = Math.exp(-255 * t) + 0.55 * Math.exp(-410 * Math.abs(t - 0.011));
      data[i] = 0.22 * tyre * Math.exp(-96 * t) + crack * (0.51 * noise + 0.17 * Math.sin(2 * Math.PI * 1860 * t));
    } else {
      const ring = Math.sin(2 * Math.PI * (log ? 365 : 1450) * t);
      const body = 0.52 * tyre * Math.exp(-(log ? 36 : 55) * t);
      data[i] = body + 0.18 * ring * Math.exp(-(log ? 71 : 140) * t) + 0.28 * noise * Math.exp(-(log ? 185 : 90) * t);
    }
  }
  return buffer;
}

// A low tyre thud, then the chain striking the stay as the shock rebounds.
function touchdown(ctx, fall = false) {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * (fall ? 1 : 0.32)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const thud = Math.sin(2 * Math.PI * (67 * t + 1.25 * (1 - Math.exp(-52 * t))));
    const rattle = Math.exp(-Math.abs(t - 0.045) * 180) + 0.48 * Math.exp(-Math.abs(t - 0.078) * 240);
    const crack = Math.exp(-58 * t) + 0.55 * rattle;
    data[i] = 0.76 * thud * Math.exp(-21 * t) + 0.38 * crack * (2 * Math.random() - 1);
    // The bar strikes the dirt as the rider lands on their side. A pair
    // of short metal resonances gives way to a longer scrape over gravel.
    if (fall && t >= 0.4) {
      const s = t - 0.4;
      const clank = Math.sin(2 * Math.PI * 954 * s) + 0.6 * Math.sin(2 * Math.PI * 1673 * s);
      const scrape = (2 * Math.random() - 1) * (0.33 + 0.11 * Math.cos(79 * s));
      data[i] += 0.22 * clank * Math.exp(-35 * s) + scrape * Math.exp(-8 * s);
    }
  }
  return buffer;
}

export function bikeMix(p, firstPerson, { wind, wet }, cadence = 1) {
  const near = firstPerson ? 1 : 0.66;
  const onset = p.pushing ? 0.65 : 1.7;
  const moving = near * smoothstep(0, onset, p.speed);
  const vertical = p.airborne ? p.vy ?? 0 : 0;
  const speed = Math.hypot(p.speed, vertical);
  const rush = smoothstep(8, 18, speed);
  const seal = p.seal ?? 0;
  const pressureOnDirt = Math.sqrt(clamp(p.load ?? 1, 0, 1.65));
  const rolling = p.airborne ? 0 : moving * Math.sqrt(clamp(p.speed / 12)) * pressureOnDirt;
  const drive = p.pushing ? 0 : smoothstep(0, 0.25, p.pedal);
  const air = Math.hypot(p.speed * Math.sin(p.heading) - wind[0], -p.speed * Math.cos(p.heading) - wind[1], vertical);
  const pressure = clamp(air / 16) ** 2 * (1 - 0.26 * p.tuck);
  const spin = rearSpeed(p);
  // A sliding front tyre sounds brighter and closer to the inside of
  // the bend than the tail stepping out behind the rider.
  const front = smoothstep(0.3, 1.65, p.frontSlip ?? 0);
  return {
    hub: {
      level: 0.42 * moving * (1 - drive) * smoothstep(0, 1, spin),
      rate: spin * HUB_SECONDS / CIRCUMFERENCE, hz: 3400, band: 1.3, pan: 0.12,
    },
    chain: {
      level: 0.58 * moving * drive * (1 + 0.21 * Math.sin(2 * p.crank)),
      rate: cadence, hz: 1750, band: 0.85, pan: 0.27,
    },
    tread: {
      level: rolling * (0.29 + 0.26 * p.roughness) * (1 + 0.16 * rush) * (1 - 0.48 * seal),
      rate: 0.45 + p.speed * 0.045, hz: lerp(1700 + 4200 * p.roughness - 750 * wet, 680 + 320 * wet, seal) + 850 * rush, pan: 0,
    },
    scrub: {
      level: rolling * (0.87 * p.skid + 0.18 * p.brake + 0.09 * wet + 0.2 * front),
      rate: 0.8 + 0.04 * p.speed, hz: 870 + 750 * p.skid + 1700 * front, band: 0.7,
      pan: lerp(-0.85 * (p.yawSlip ?? 0), 0.42 * (p.lean ?? 0), front),
    },
    slipstream: {
      level: near * smoothstep(0, onset, speed) * pressure * (firstPerson ? 0.83 : 0.49) * (1 + 0.18 * rush),
      rate: 0.72 + 0.43 * pressure, hz: 1900 + 4800 * pressure, pan: 0,
    },
  };
}

export class BikeSound {
  constructor(ctx, output, recordings) {
    this.ctx = ctx;
    this.output = output;
    this.recordings = recordings;
    this.loops = new Map();
    this.knockSources = new Set();
  }

  // The valley supplies the slipstream. Build the rest only on first use.
  clip(name) {
    if (name === 'slipstream') return this.recordings.get(name);
    if (name === 'scrub') name = 'tread';
    this.buffers ??= {};
    const buffer = this.buffers[name] ??= name === 'tread' ? dirt(this.ctx)
      : name === 'hub' ? teeth(this.ctx, 36, HUB_SECONDS) : teeth(this.ctx, 32, 1);
    return { buffer, loop: { start: 0, end: buffer.duration } };
  }

  // Use one of the valley's four recorded footfalls on each heel strike.
  // Select the surface only for a step, keeping terrain out of the mixer loop.
  footfall(p, step, close) {
    const dirt = p.trail || p.roughness < 0.5 || p.ground?.line?.(p.x, p.z, p.heading);
    const clip = this.recordings.get(dirt ? 'shingle' : 'paddock');
    if (!clip) return;
    const ctx = this.ctx, time = ctx.currentTime;
    const source = ctx.createBufferSource(), pan = ctx.createStereoPanner();
    const level = gain(ctx, this.output, 0);
    source.buffer = clip.buffer;
    const rate = 0.9 + Math.random() * 0.15;
    source.playbackRate.value = rate;
    pan.pan.value = step % 2 ? -0.08 : -0.28;
    source.connect(pan).connect(level);
    const end = time + 0.45 / rate, amount = close ? 0.5 : 0.36;
    level.gain.setValueAtTime(0, time);
    level.gain.linearRampToValueAtTime(amount, time + 0.008);
    level.gain.setValueAtTime(amount, end - 0.045);
    level.gain.linearRampToValueAtTime(0, end);
    source.start(time, step % 4 * 0.45, 0.45);
  }

  // Both wheels may have crossed the same obstacle since the last
  // mix. Start the first knock now and keep their spacing on the audio clock.
  playStrikes(strikes, close, wet, time) {
    this.knocks ??= {};
    for (const { kind, power, rear, tick } of strikes) {
      if (power <= 0) continue;
      const clip = this.knocks[kind] ??= { buffer: knock(this.ctx, kind) };
      const rate = (rear ? 0.9 : 1) + 0.07 * Math.random();
      const when = time + (tick - strikes[0].tick) * DT;
      const v = voice(this.ctx, this.output, clip, rate, false, when);
      v.filter.frequency.value = (kind === 'log' ? 3600 : 7400) * (1 - 0.38 * wet);
      v.level.gain.value = (close ? 0.53 : 0.37) * Math.sqrt(power);
      this.knockSources.add(v.source);
      v.source.onended = () => this.knockSources.delete(v.source);
    }
  }

  update(explorer, weather) {
    const p = explorer?.rider, time = this.ctx.currentTime;
    const active = p?.started && !p.paused && !p.suspended && !p.finished;
    // A crash can stop both wheels before the next audio update.
    // Keep the event identity across pause, but cut its tail on a retry.
    if (this.hit && (!active || p.fall !== this.fall)) {
      settle(this.hit.level.gain, 0, time, 0.01);
      this.hit.source.stop(time + 0.05);
      this.hit = null;
    }
    if (active && p.fall && p.fall !== this.fall && p.fall.elapsed < 0.25) {
      this.crash ??= { buffer: touchdown(this.ctx, true) };
      const hit = this.hit = voice(this.ctx, this.output, this.crash, 1, false);
      hit.pan.pan.value = 0.42 * p.fall.side;
      hit.filter.frequency.value = 4200 + 3600 * p.roughness - 1500 * weather.wet;
      hit.level.gain.value = 0.55 + 0.45 * p.fall.power;
    }
    if (p) this.fall = p.fall;
    // A vertical drop has wind and a landing even with both wheels still.
    const landing = active && !p.airborne && p.impact > this.impact + 0.45;
    const riding = active && !p.fall && (p.airborne || landing || p.speed > 0 || p.reverse);
    const continuing = riding && this.rider === p && this.retry === p.retry;
    if (!continuing) {
      for (const source of this.knockSources) source.stop(time);
      this.knockSources.clear();
      if (this.rider?.strikes) this.rider.strikes.length = 0;
      if (p?.strikes) p.strikes.length = 0;
    }
    if (!riding) {
      if (!this.rider) return;
      for (const v of this.loops.values()) {
        settle(v.level.gain, 0, time, 0.025);
        v.source.stop(time + 0.16);
      }
      this.loops.clear();
      this.rider = null;
      return;
    }
    const dt = time - this.last;
    const cadence = continuing && dt > 0 ? clamp((p.crank - this.crank) / (2 * Math.PI * dt), 0.35, 2.2) : 1;
    const close = explorer.rideView.firstPerson;
    const step = p.reverse || (p.pushing && p.walk > 0.5) ? Math.floor(p.stride / Math.PI) : null;
    if (continuing && step != null && step !== this.step) this.footfall(p, step, close);
    this.step = step;
    const layers = bikeMix(p, close, weather, cadence);
    for (const [name, { level, rate, hz, band, pan }] of Object.entries(layers)) {
      let v = this.loops.get(name);
      if (!v) {
        if (!level) continue;
        const clip = this.clip(name);
        if (!clip) continue; // Slipstream may still be decoding.
        v = voice(this.ctx, this.output, clip, rate);
        if (band) {
          v.filter.type = 'bandpass';
          v.filter.Q.value = band;
        }
        v.pan.pan.value = pan;
        v.filter.frequency.value = hz;
        this.loops.set(name, v);
      }
      settle(v.level.gain, level, time, 0.025);
      if (name === 'scrub') settle(v.pan.pan, pan, time, 0.04);
      settle(v.source.playbackRate, rate, time, 0.051);
      settle(v.filter.frequency, hz, time, 0.04);
    }
    if (p.strikes?.length) {
      if (!p.airborne) this.playStrikes(p.strikes, close, weather.wet, time);
      p.strikes.length = 0;
    }
    // Only the rising edge matters. Unpausing on the runout mustn't
    // retrigger a landing that is already decaying in the suspension.
    const tap = (p.frontImpact ?? 0) > this.frontImpact + 0.45 && p.impact <= this.impact + 0.45;
    if (continuing && !p.airborne && (tap || landing)) {
      this.landing ??= { buffer: touchdown(this.ctx) };
      const v = voice(this.ctx, this.output, this.landing, tap ? 1.32 : 0.92 + 0.14 * Math.random(), false);
      v.filter.frequency.value = 4500 + 4000 * p.roughness;
      v.level.gain.value = (close ? 1 : 0.72) * clamp(tap ? p.frontImpact / 8 : p.impact / 4);
    }
    this.rider = p;
    this.retry = p.retry;
    this.impact = p.impact;
    this.frontImpact = p.frontImpact ?? 0;
    this.last = time;
    this.crank = p.crank;
  }
}
