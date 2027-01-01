import assert from 'node:assert/strict';
import test from 'node:test';
import { BikeSound, bikeMix } from '../../internal/valley/web/js/bike-sound.js';
import { Rider } from '../../internal/valley/web/js/downhill.js';

const rider = {
  x: 0, z: 0, heading: 0, speed: 8, roughness: 0.3, pedal: 0, crank: 0,
  brake: 0, skid: 0, tuck: 0, airborne: false, started: true, impact: 0,
};
const calm = { wind: [0, 0], wet: 0 };
const ride = (changes, firstPerson = true, weather = calm) => bikeMix({ ...rider, ...changes }, firstPerson, weather);

test('the freehub follows wheel speed and goes quiet when the pedals engage', () => {
  const slow = ride({ speed: 5 }), fast = ride({ speed: 10 }), driving = ride({ pedal: 1 });
  assert.ok(slow.hub.level > 0);
  assert.equal(fast.hub.rate, 2 * slow.hub.rate);
  assert.equal(driving.hub.level, 0);
  assert.ok(driving.chain.level > slow.chain.level);
});

test('a skid scrapes, loose stones rattle and neither follows the wheels into the air', () => {
  const smooth = ride({ roughness: 0 }), loose = ride({ roughness: 1 });
  const skid = ride({ brake: 1, skid: 0.9 }), jump = ride({ brake: 1, skid: 0.9, airborne: true });
  assert.ok(loose.tread.level > smooth.tread.level);
  assert.ok(skid.scrub.level > smooth.scrub.level);
  assert.equal(jump.tread.level, 0);
  assert.equal(jump.scrub.level, 0);
  assert.ok(jump.slipstream.level > 0);
  for (const voice of Object.values(ride({ speed: 0 }))) assert.equal(voice.level, 0);
});

test('tyres hum on sealed roads while the wind and drivetrain still track speed', () => {
  const loose = ride({}), paved = ride({ seal: 1 });
  assert.ok(paved.tread.level > 0 && paved.tread.level < loose.tread.level * 0.7);
  assert.ok(paved.tread.hz < loose.tread.hz);
  assert.deepEqual(paved.hub, loose.hub);
  assert.deepEqual(paved.slipstream, loose.slipstream);
});

test('the rider hears more wind than the chase camera, especially into a headwind', () => {
  const wind = { ...calm, wind: [0, 4] };
  const head = ride({}, true, wind), tail = ride({ heading: Math.PI }, true, wind);
  assert.ok(head.slipstream.level > tail.slipstream.level);
  assert.ok(head.slipstream.level > ride({}, false, wind).slipstream.level);
  assert.ok(head.slipstream.level > ride({ tuck: 1 }, true, wind).slipstream.level);
});

test('a vertical drop builds wind noise with no tyre or freehub sound', () => {
  const slow = ride({ airborne: true, speed: 0, vy: -4 });
  const fast = ride({ airborne: true, speed: 0, vy: -18 });
  assert.ok(fast.slipstream.level > slow.slipstream.level && slow.slipstream.level > 0);
  assert.equal(fast.hub.level + fast.tread.level + fast.scrub.level, 0);
  const clip = { buffer: { duration: 1 }, loop: { start: 0, end: 1 } };
  const { tick, sources } = listen(new Map([['slipstream', clip]]));
  tick({ airborne: true, speed: 0, vy: -5 });
  assert.equal(sources.length, 1);
  assert.equal(sources[0].buffer, clip.buffer);
  tick({ airborne: false, vy: 0, impact: 5 });
  tick({ impact: 2 });
  assert.ok(sources[0].end && sources.length === 2 && !sources[1].loop);
});

test('a loaded carve rumbles and the scrubbing sound follows the rear wheel out of a slide', () => {
  const light = ride({ load: 0.2 }), loaded = ride({ load: 1.7, lean: 0.55 });
  assert.ok(loaded.tread.level > light.tread.level);
  const left = ride({ skid: 0.8, yawSlip: 0.28 }), right = ride({ skid: 0.8, yawSlip: -0.28 });
  assert.ok(left.scrub.pan < 0 && right.scrub.pan === -left.scrub.pan);
  assert.equal(ride({ load: 0 }).scrub.level, 0);
});

test('the front tyre rasps into a washout and falls quiet when unloaded', () => {
  const slide = { skid: 0.9, yawSlip: 0.22, lean: 0.55 };
  const rear = ride(slide).scrub;
  const losing = ride({ ...slide, frontSlip: 0.9 }).scrub;
  const front = ride({ ...slide, frontSlip: 1.7 }).scrub;
  assert.ok(front.hz > losing.hz && losing.hz > rear.hz);
  assert.ok(front.level > rear.level && front.pan > 0 && rear.pan < 0);
  assert.equal(ride({ ...slide, frontSlip: 1.7, airborne: true }).scrub.level, 0);
  assert.deepEqual(ride({ ...slide, frontSlip: 0.05 }).scrub, rear);
});

test('the tyre texture and wind keep building on a fast runout', () => {
  for (const first of [false, true]) {
    const enter = ride({ speed: 8 }, first), fast = ride({ speed: 13 }, first);
    const sprint = ride({ speed: 16 }, first), peak = ride({ speed: 20 }, first);
    assert.ok(enter.tread.hz < fast.tread.hz && fast.tread.hz < sprint.tread.hz);
    assert.ok(fast.tread.level < sprint.tread.level);
    assert.ok(peak.slipstream.level > sprint.slipstream.level && peak.slipstream.level <= 1);
    assert.equal(peak.slipstream.level, ride({ speed: 30 }, first).slipstream.level);
  }
});

function listen(recordings = new Map()) {
  const sources = [], levels = [], filters = [];
  const param = () => ({ setTargetAtTime(value) { this.value = value; }, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const connect = next => next;
  const ctx = {
    currentTime: 0, sampleRate: 48000,
    createBuffer(channels, length, rate) {
      const data = new Float32Array(length);
      return { duration: length / rate, getChannelData: () => data };
    },
    createGain() {
      const gain = param();
      levels.push(gain);
      return { connect, gain };
    },
    createBiquadFilter() {
      const frequency = param();
      filters.push(frequency);
      return { connect, Q: {}, frequency };
    },
    createStereoPanner: () => ({ connect, pan: param() }),
    createBufferSource: () => ({
      connect, playbackRate: param(), start(...args) { this.startArgs = args; sources.push(this); }, stop(end) { this.end = end; },
    }),
  };
  const mix = new BikeSound(ctx, {}, recordings);
  const explorer = { rider: { ...rider }, rideView: { firstPerson: true } };
  const tick = (changes, seconds = 0.05, weather = calm) => {
    ctx.currentTime += seconds;
    Object.assign(explorer.rider, changes);
    mix.update(changes && explorer, weather);
  };
  return { ctx, sources, tick, levels, filters, explorer };
}

test('chain cadence follows the cranks at 90 RPM, independent of the audio update interval', () => {
  for (const dt of [0.04, 0.07, 0.1]) {
    const { sources, tick } = listen();
    // Turn the pedals in mid-air to isolate the chain from the tyres and hub.
    tick({ airborne: true, pedal: 1 });
    tick({ crank: 1.5 * 2 * Math.PI * dt }, dt);
    assert.equal(sources.length, 1);
    const [chain] = sources;
    const rpm = chain.playbackRate.value * 60 / chain.buffer.duration;
    assert.ok(Math.abs(rpm - 90) < 0.1);
  }
});

test('a front wheel set-down makes a light tyre tap without a second landing', () => {
  const { sources, tick } = listen();
  for (const frontImpact of [0, 1.6, 0.85, 0.3, 0]) tick({ frontImpact });
  const hits = sources.filter(s => !s.loop);
  assert.equal(hits.length, 1);
  assert.ok(hits[0].playbackRate.value > 1);
});

test('sticks crack, logs knock and rocks clack once per wheel, with a deeper rear strike', () => {
  const { tick, sources, levels, filters } = listen();
  const hits = () => sources.filter(s => !s.loop);
  tick({ ticks: 0 });
  let t = 0;
  for (const kind of ['stick', 'log', 'rock']) {
    const count = hits().length;
    const front = { kind, tick: t + 3, power: 0.35, rear: false };
    tick({ ticks: t + 6, strikes: [front] });
    tick({ ticks: t + 12 });
    assert.equal(hits().length, count + 1);
    const first = hits().at(-1);
    const level = levels.at(-1).value, hz = filters.at(-1).value;
    const rear = { kind, tick: t + 13, power: 0.8, rear: true };
    tick({ ticks: t + 18, strikes: [rear] }, 0.05, { ...calm, wet: 1 });
    assert.equal(hits().length, count + 2);
    const second = hits().at(-1);
    assert.equal(first.buffer, second.buffer);
    assert.ok(second.playbackRate.value < first.playbackRate.value);
    assert.ok(level > 0 && levels.at(-1).value > level && levels.at(-1).value < 1);
    assert.ok(filters.at(-1).value < hz);
    const samples = first.buffer.getChannelData(0);
    assert.ok(samples.every(x => Number.isFinite(x) && Math.abs(x) <= 1));
    assert.ok(samples.some(x => Math.abs(x) > 0.1));
    t += 18;
  }
  const [stick, , log, , rock] = hits();
  assert.ok(stick.buffer.duration < rock.buffer.duration && rock.buffer.duration < log.buffer.duration);
});

test('a single slow frame over a log plays both tyres once at their actual spacing', () => {
  const { explorer, sources, tick, ctx } = listen();
  const log = { kind: 'log', x: 0, z: -1.07, dx: 0.7, dz: 0, radius: 0.082, height: 0.13 };
  const ground = Object.assign(() => 400, { roughness: () => 0.2, obstacles: () => [log] });
  const p = explorer.rider = new Rider(null, false, { x: 0, z: 0, heading: 0, ground });
  tick({ speed: 16, started: true });
  p.update(0.1, { ahead: 0, aside: 0 }, calm);
  tick({}, 0.1);
  const hits = () => sources.filter(s => !s.loop);
  assert.equal(hits().length, 2);
  const [front, rear] = hits();
  assert.ok(front.playbackRate.value > rear.playbackRate.value);
  assert.equal(front.startArgs[0], ctx.currentTime);
  assert.ok(Math.abs(rear.startArgs[0] - front.startArgs[0] - 10 / 120) < 1e-8);
  assert.equal(p.strikes.length, 0);
  tick({});
  assert.equal(hits().length, 2);
});

test('a retry, pause or dismount cancels queued knocks and drops impacts accumulated on mute', () => {
  const front = { kind: 'log', tick: 1, power: 0.5, rear: false };
  const rear = { ...front, tick: 11, rear: true };
  for (const stop of [{ retry: 1 }, { paused: true }, null]) {
    const { tick, sources, ctx, explorer } = listen();
    tick({ ticks: 0, retry: 0 });
    tick({ ticks: 12, strikes: [front, rear] }, 0.1);
    const hits = () => sources.filter(s => !s.loop);
    assert.equal(hits().length, 2);
    explorer.rider.strikes.push({ ...front, tick: 13 });
    tick(stop, 0.04);
    assert.ok(hits()[1].end <= ctx.currentTime);
    assert.equal(explorer.rider.strikes.length, 0);
    if (!stop) explorer.rider.strikes.push({ ...front, tick: 14 });
    tick({ ticks: 18, paused: false });
    tick({ ticks: 24 });
    assert.equal(hits().length, 2);
  }
});

test('old obstacle strikes stay silent across a jump, pause or return to a practice marker', () => {
  const { tick, sources } = listen();
  const strike = tick => ({ kind: 'rock', tick, power: 0.6, rear: false });
  tick({ ticks: 6, retry: 0, strikes: [strike(4)] });
  tick({ ticks: 12, airborne: true, strikes: [strike(8)] });
  tick({ ticks: 18, airborne: false });
  tick({ ticks: 19, paused: true, strikes: [strike(19)] });
  tick({ ticks: 25, paused: false });
  tick({ ticks: 31 });
  tick({ ticks: 3, retry: 1, strikes: [strike(1)] });
  tick({ ticks: 9 });
  assert.ok(sources.every(s => s.loop));
  tick({ ticks: 15, strikes: [strike(12)] });
  assert.equal(sources.filter(s => !s.loop).length, 1);
});

test('a touchdown makes one thump, even if the impact decays across several audio updates', () => {
  const { sources, tick } = listen();
  const landings = () => sources.filter(source => !source.loop).length;
  tick({ airborne: true });
  assert.equal(landings(), 0);
  for (const impact of [4, 3, 2, 1, 0]) tick({ airborne: false, impact });
  assert.equal(landings(), 1);
  tick({ airborne: true });
  tick({ airborne: false, impact: 2 });
  assert.equal(landings(), 2);
  for (const source of sources) {
    const pcm = source.buffer.getChannelData(0);
    assert.ok(pcm.every(Number.isFinite) && pcm.some(sample => Math.abs(sample) > 0.01));
  }
});

test('a crash silences the wheels, thumps once and clatters as the bike hits the ground, even at zero speed', () => {
  const { sources, tick, ctx } = listen();
  const hits = () => sources.filter(s => !s.loop);
  const fall = { kind: 'impact', side: 1, speed: 9, power: 0.66, elapsed: 0.01, slide: 0 };
  tick({ retry: 0 });
  tick({ speed: 0, impact: 9, fall });
  assert.ok(sources.filter(s => s.loop).every(s => s.end));
  assert.equal(hits().length, 1);
  const [hit] = hits();
  const pcm = hit.buffer.getChannelData(0);
  assert.ok(pcm.every(Number.isFinite));
  assert.ok(pcm.slice(0, 0.1 * ctx.sampleRate).some(x => Math.abs(x) > 0.1));
  assert.ok(pcm.slice(0.4 * ctx.sampleRate).some(x => Math.abs(x) > 0.1));
  tick({ paused: true });
  assert.ok(hit.end <= ctx.currentTime + 0.1);
  tick({ paused: false });
  fall.elapsed = 0.8;
  tick({});
  assert.equal(hits().length, 1);
  tick({ fall: null, impact: 0, speed: 8 });
  tick({ fall: { ...fall, elapsed: 0, kind: 'washout' }, speed: 0 });
  assert.equal(hits().length, 2);
  tick({ retry: 1, speed: 8, fall: null, impact: 7 });
  assert.ok(hits()[1].end <= ctx.currentTime + 0.1);
  assert.equal(hits().length, 2);
});

test('backing up scuffs boots without a freehub buzz or a pedal stroke', () => {
  const shingle = { buffer: { duration: 1.8 } };
  const { tick, sources } = listen(new Map([['shingle', shingle]]));
  tick({ speed: 0, backing: 1, reverse: 1, stride: 0, pedal: 0 });
  tick({ stride: Math.PI + 0.1 });
  assert.ok(sources.some(s => s.buffer === shingle.buffer));
  assert.equal(sources.filter(s => s.loop).length, 0);
});

test('pushing rolls the tyres and sounds a boot at each heel strike, without driving the chain', () => {
  const shingle = { buffer: { duration: 1.8 } }, paddock = { buffer: { duration: 1.8 } };
  const { tick, sources } = listen(new Map([['shingle', shingle], ['paddock', paddock]]));
  const boots = () => sources.filter(s => !s.loop);
  const push = { speed: 0.55, pedal: 1, walk: 1, pushing: true };
  assert.equal(ride(push).chain.level, 0);
  assert.ok(ride(push).tread.level > 0);
  const step = Math.PI;
  tick({ ...push, stride: 0.1, retry: 0 });
  for (const stride of [1, step - 0.1, step + 0.05, step + 0.3, 2 * step + 0.1]) tick({ stride });
  assert.equal(boots().length, 2);
  assert.ok(boots().every(s => s.buffer === shingle.buffer));
  assert.notEqual(boots()[0].startArgs[1], boots()[1].startArgs[1]);
  tick({ paused: true });
  tick({ paused: false, stride: 3 * step });
  tick({ retry: 1, stride: 0 });
  assert.equal(boots().length, 2);
  tick({ roughness: 0.86, stride: step });
  assert.equal(boots().length, 3);
  assert.equal(boots()[2].buffer, paddock.buffer);
  tick({ speed: 0, stride: 2 * step });
  assert.equal(boots().length, 3);
});

test('pausing, muting, finishing and dismounting retire every bike loop without replaying a landing', () => {
  const { ctx, sources, tick } = listen();
  tick({ started: false });
  assert.equal(sources.length, 0);
  for (const stop of [{ paused: true }, null, { finished: true }, { started: false }]) {
    tick({ started: true, paused: false, impact: 2, finished: false });
    assert.ok(sources.some(s => s.loop && !s.end));
    tick(stop);
    assert.ok(sources.every(s => s.loop && s.end <= ctx.currentTime + 0.25));
  }
});

test('returning to a marker cuts the previous cadence and does not play an impact recorded at the marker', () => {
  const { tick, sources } = listen();
  tick({ retry: 0, crank: 9 });
  tick({ retry: 1, crank: 1, impact: 3 });
  assert.ok(sources.every(s => s.loop));
  tick({ suspended: true });
  assert.ok(sources.every(s => s.end));
});
