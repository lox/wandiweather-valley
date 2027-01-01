import assert from 'node:assert/strict';
import test from 'node:test';
import { bikePanel } from '../../internal/valley/web/js/bike-panel.js';
import { Rider } from '../../internal/valley/web/js/downhill.js';
import { Explorer } from '../../internal/valley/web/js/explore.js';
import { LOW_START, START } from '../../internal/valley/web/js/places.js';
import { Trail } from '../../internal/valley/web/js/singletrack.js';

function ride(mode = 'timed', onStart = () => {}) {
  const nodes = new Map();
  const make = () => ({
    style: {}, children: [], append(...children) { this.children.push(...children); },
    focus() { this.focused = true; }, close() { this.open = false; }, showModal() { this.open = true; },
    addEventListener(name, fn) { this[name] = fn; },
    setAttribute(name, value) { this[name] = String(value); },
  });
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, make());
    return nodes.get(id);
  };
  const page = Object.assign(make(), { getElementById: get, createElement: make });
  const trail = new Trail({ id: 'flight-school', grade: 'blue', name: 'Test', points: [[0, 0, 430], [0, -180, 410]], half: 1.4, rough: 0.2, bank: 0.4 });
  const explorer = {
    viewer: { trails: [trail], post: {}, time: 500 }, rideView: {}, held: new Set(),
    startRide(t, assist, origin) {
      const ground = Object.assign(() => 420, { roughness: () => 0.3 });
      this.rider = new Rider(t, assist, { x: 6, z: 3, heading: 1, ...origin, ground });
    },
    release() { this.held.clear(); },
    syncTrial: Explorer.prototype.syncTrial,
    takeOff() { this.rider = null; },
  };
  const weather = { wind: [1, 2], wet: 0.82 };
  get('bike-weather').value = 'valley';
  const panel = bikePanel(explorer, onStart, page);
  if (mode === 'here') get('bike').click();
  else panel.open(trail.id);
  if (mode === 'timed' || mode === 'follow') {
    get('bike-games').click();
    get('bike-' + mode).click();
    get('trail-list').children[0].children[0].click();
  }
  const p = explorer.rider;
  p.update(3, { ahead: 1, aside: 0 }, weather);
  panel.update(weather);
  const key = (code, opts) => page.keydown({ code, target: get('view'), ...opts });
  return { p, get, explorer, panel, weather, key, page };
}

test('Bike starts free where you are, with no gate, clock, automatic pace or accidental retry', () => {
  const { p, get, explorer, key, page } = ride('here');
  assert.ok(!get('trails').open);
  assert.ok(!p.assist && !p.timed && !p.trail);
  assert.ok(get('bike-bar').hidden && get('run-time').hidden);
  assert.ok(get('bike-assist').hidden && get('bike-retry').hidden);
  key('KeyR');
  assert.equal(explorer.rider, p);
  get('view').focused = false;
  page.close({ target: { tagName: 'DIALOG' } });
  assert.ok(get('view').focused, 'return from Settings to the road');
});

test('the bike shortcut starts on clear dirt, while a live switch drops in even over the opening view', () => {
  const { explorer, get, panel } = ride('here');
  const t = explorer.viewer.trails[0];
  explorer.mode = 'fly';
  for (const place of [START, LOW_START]) {
    explorer.takeOff();
    explorer.viewer.camera = { position: { x: place.x, z: -place.north } };
    panel.open('');
    const p = explorer.rider;
    assert.equal(p.trail, null);
    assert.equal(p.x, t.at(t.start).x);
    assert.equal(p.z, t.at(t.start).z);
    assert.ok(!p.assist && !p.timed && !get('trails').open);
    explorer.takeOff();
    get('bike').click();
    assert.equal(explorer.rider.x, 6, 'live switch uses the current location');
  }
  explorer.takeOff();
  explorer.viewer.camera.position.x += 1;
  get('bike').click();
  assert.equal(explorer.rider.x, 6, 'mount here once the player moves away from the opening view');
});

test('a drop shows ground clearance until touchdown and keeps practice unavailable in the air', () => {
  const { p, panel, weather, get } = ride('free');
  Object.assign(p, { airborne: true, dropping: true, height: 36.5, airTime: 1.2, speed: 0, vy: -12 });
  panel.update(weather);
  assert.match(get('bike-cue').textContent, /37 m/);
  assert.equal(get('bike-speed').textContent, '43');
  assert.ok(get('bike-mark').disabled && get('run-time').hidden);
  Object.assign(p, { dropping: false, height: 0.5 });
  panel.update(weather);
  assert.match(get('bike-cue').textContent, /Air · 1.2 s/);
});

test('a free ride can practise a corner and clear the marker without leaving the bike or enabling a clock', () => {
  const { p, get, key, explorer, panel, weather } = ride('free');
  assert.equal(p.trail, null);
  const pose = () => [p.x, p.z, p.heading, p.speed, p.line];
  const start = pose();
  key('KeyB');
  p.update(1, { ahead: 0, aside: 1 }, weather);
  key('KeyR');
  assert.deepEqual(pose(), start);
  p.update(1, { ahead: 1, aside: -1 }, weather);
  const here = pose();
  get('new-run').click();
  panel.update(weather);
  assert.equal(explorer.rider, p);
  assert.deepEqual(pose(), here);
  assert.ok(!p.practice && get('run-time').hidden && get('bike-entry').hidden);
});

test('free ride reads a bend in either direction and warns about a fast approach without braking', () => {
  const { p, get, panel, weather } = ride('free');
  const path = { half: 1, heading: p.heading, offset: 0, distance: 36, direction: 1 };
  const at = () => ({ y: p.y, bank: 0.1, roughness: 0.25, curvature: -0.18 });
  path.trail = { name: 'Wiggles', features: [], at, length: 80 };
  p.ground.line = () => path;
  const cue = speed => {
    p.speed = speed;
    panel.update(weather);
    return get('bike-cue').textContent;
  };
  assert.match(cue(12), /Brake.*Left/);
  assert.equal(p.brake, 0);
  assert.match(get('bike-distance').textContent, /Wiggles/);
  assert.doesNotMatch(cue(4), /Brake/);
  path.direction = -1;
  assert.match(cue(12), /Right/);
  path.heading += Math.PI / 2;
  assert.doesNotMatch(cue(12), /Right|Left|Brake/);
  path.heading = p.heading;
  path.direction = 1;
  path.trail.at = () => ({ ...at(), curvature: 0.05 });
  assert.doesNotMatch(cue(7), /Brake|Right/);
  assert.match(cue(18), /Brake.*Right/, 'a fast sweeper can need braking too');
  assert.ok(!p.timed && !p.assist && !p.trail);
});

test('off the dirt Rejoin is optional and preserves free ride, and an explicit marker always wins', () => {
  const { key, explorer, get, panel, p, weather } = ride('free');
  const trail = explorer.viewer.trails[0];
  const on = { trail, heading: p.heading, direction: 1, half: 1, offset: 0, distance: 50 };
  let path = on;
  p.ground.line = () => path;
  panel.update(weather);
  assert.ok(get('bike-retry').hidden);
  path = null;
  panel.update(weather);
  assert.equal(explorer.rider, p);
  assert.equal(get('bike-retry').textContent, 'Rejoin');
  key('KeyR');
  const next = explorer.rider;
  assert.ok(!next.trail && !next.started && !next.timed && !next.assist);
  assert.ok(next.z < -35 && next.z > -50, 'room to try the corner again');
  next.update(1, { ahead: 1, aside: 0 }, weather);
  next.ground.line = () => on;
  panel.update(weather);
  key('KeyB');
  next.ground.line = () => null;
  panel.update(weather);
  assert.equal(get('bike-retry').textContent, 'Retry');
  key('KeyR');
  assert.equal(explorer.rider, next);
  assert.ok(next.practice && next.retry);
});

for (const [change, move] of [
  ['back on the trail', (p, line) => { p.ground.line = () => line; }],
  ['in the air', p => { p.airborne = true; }],
  ['past the 60 m limit', p => { p.distance += 0.2; }],
]) {
  test(`a stale Free ride Rejoin cannot rewind a rider ${change}`, () => {
    const { p, explorer, panel, weather, get, key } = ride('free');
    const trail = explorer.viewer.trails[0];
    const line = { trail, heading: p.heading, direction: 1, half: 1, offset: 0, distance: 50 };
    p.ground.line = () => line;
    panel.update(weather);
    p.ground.line = () => null;
    p.distance += 59.9;
    panel.update(weather);
    assert.equal(get('bike-retry').textContent, 'Rejoin');
    move(p, line);
    panel.update(weather, false);
    key('KeyR');
    assert.ok(explorer.rider === p && p.started && p.speed > 0);
    panel.update(weather);
    assert.ok(get('bike-retry').hidden);
  });
}

test('retrying an off-trail marker cannot leave a Rejoin shortcut to a later section of trail', () => {
  const { p, explorer, panel, weather, get, key } = ride('free');
  const trail = explorer.viewer.trails[0];
  key('KeyB');
  p.distance += 75;
  p.ground.line = () => ({ trail, heading: p.heading, direction: 1, half: 1, offset: 0, distance: 120 });
  panel.update(weather);
  key('KeyR');
  p.ground.line = () => null;
  get('new-run').click();
  panel.update(weather);
  assert.ok(get('bike-retry').hidden);
});

test('a steep approach gives an earlier brake cue and a skipping wheel cannot hide it', () => {
  const { p, get, panel } = ride('free');
  let grade = 0;
  const trail = {
    features: [], length: 90, name: 'Mystic DH',
    at(s) {
      return { y: 420 - grade * s, curvature: s < 16 ? 0 : -0.06, roughness: 0.6, bank: -0.23 };
    },
  };
  p.speed = 13;
  p.ground.line = () => ({ trail, distance: 0, direction: 1, offset: 0, half: 1, heading: p.heading });
  const cue = () => {
    panel.update({ wet: 0 });
    return get('bike-cue').textContent;
  };
  assert.doesNotMatch(cue(), /Brake/);
  grade = 0.29;
  assert.match(cue(), /Brake.*Left/);
  p.airborne = true;
  p.airTime = 0.04;
  assert.match(cue(), /Brake.*Left/);
  p.airTime = 0.25;
  assert.match(cue(), /Air/);
});

test('on wet downhill dirt a fast sweeper can need braking over three seconds away', () => {
  const { p, get, panel } = ride('free');
  const trail = {
    features: [], length: 110, name: 'Boogaloo',
    at(s) {
      return { y: 420 - 0.21 * s, curvature: s < 50 ? 0 : 0.019, roughness: 0.75, bank: 0.05 };
    },
  };
  p.speed = 16;
  p.ground.line = () => ({ trail, distance: 0, direction: 1, offset: 0, half: 1, heading: p.heading });
  panel.update({ wet: 0 });
  assert.doesNotMatch(get('bike-cue').textContent, /Brake/);
  panel.update({ wet: 1 });
  assert.match(get('bike-cue').textContent, /Brake.*Right.*50 m/);
});

test('Free ride shows a wheelie and reports rolling backwards at walking speed', () => {
  const { p, panel, get, weather } = ride('here');
  Object.assign(p, { wheelie: 0.45 });
  panel.update(weather);
  assert.match(get('bike-cue').textContent, /Wheelie/);
  Object.assign(p, { wheelie: 0, backing: 1, reverse: 1.1, speed: 0 });
  panel.update(weather);
  assert.match(get('bike-cue').textContent, /Backing/);
  assert.equal(get('bike-speed').textContent, '4');
  assert.ok(get('bike-mark').disabled);
});

test('holding Hop or Lift / slide releases on capture loss and returns focus to the road', () => {
  const { get, explorer, page } = ride('free');
  for (const [id, key] of [['bike-dab', 'dab'], ['bike-hop', 'up']]) {
    const button = get(id);
    button.setPointerCapture = id => assert.equal(id, 7);
    button.pointerdown({ pointerId: 7 });
    page.activeElement = button;
    get('view').focused = false;
    assert.ok(explorer.held.has(key));
    button.lostpointercapture();
    assert.ok(!explorer.held.has(key));
    assert.ok(get('view').focused);
  }
});

test('keyboard focus on Hop or Lift / slide lets Space hold and release the control', () => {
  const { get, explorer, p, weather } = ride('free');
  let prevented = false;
  const space = { code: 'Space', preventDefault() { prevented = true; } };
  const hop = get('bike-hop');
  hop.keydown(space);
  assert.ok(prevented);
  const pedal = dt => p.update(dt, { ahead: 1, aside: 0, preload: explorer.held.has('up') }, weather);
  pedal(0.4);
  assert.equal(p.charge, 1);
  hop.keyup(space);
  pedal(0.1);
  assert.ok(p.airborne);
  const dab = get('bike-dab');
  dab.keydown(space);
  assert.ok(explorer.held.has('dab') && !explorer.held.has('up'));
  dab.blur();
  assert.ok(!explorer.held.has('dab'));
  dab.keydown({ ...space, repeat: true });
  assert.ok(!explorer.held.has('dab'), 'changing focus mid-press cannot start a new action');
});

test('bike cues explain climbing, loss of grip and the fall before remounting', () => {
  const { p, panel, weather, get } = ride('free');
  const cue = fields => {
    Object.assign(p, fields);
    panel.update(weather);
    return get('bike-cue').textContent;
  };
  assert.match(cue({ pushing: true, walk: 1, pitch: Math.atan(0.58) }), /Pushing.*58%/);
  assert.ok(get('bike-hop').disabled && get('bike-dab').disabled && get('bike-mark').disabled);
  assert.match(cue({ blocked: true }), /Turn across/);
  assert.match(cue({ walk: 0, blocked: false, pushing: false, frontSlip: 1 }), /Front.*slip/i);
  assert.ok(!get('bike-hop').disabled && !get('bike-dab').disabled);
  for (const [kind, hint] of [['impact', /Collision/], ['washout', /Washout/], ['landing', /Hard landing/]]) {
    assert.match(cue({ recovery: 1.4, fall: { kind } }), hint);
    assert.match(cue({ recovery: 0.5 }), /Remounting/);
  }
});

test('game modes require a selection, only a time trial starts a clock and re-entering Bike is free', () => {
  const { get, explorer, panel, weather, key } = ride('here');
  key('KeyB');
  key('KeyR');
  for (const mode of ['follow', 'timed']) {
    get('bike-games').click();
    assert.ok(get('trails').open);
    get('bike-' + mode).click();
    get('trail-list').children[0].children[0].click();
    const p = explorer.rider;
    panel.update(weather);
    assert.equal(p.course.id, 'flight-school');
    assert.equal(Boolean(p.trail), mode === 'follow');
    assert.equal(p.assist, mode === 'follow', 'only Follow trail inherits Pace');
    assert.equal(get('bike-assist').hidden, mode !== 'follow');
    assert.ok(!get('bike-bar').hidden);
    assert.equal(p.timed, mode === 'timed');
    assert.equal(get('run-time').hidden, !p.timed);
    p.finished = true;
    panel.update(weather);
    assert.equal(get('finish-stats').textContent.includes('Best'), p.timed);
  }
  explorer.takeOff();
  get('bike').click();
  assert.ok(!explorer.rider.trail && !explorer.rider.timed);
});

test('dismissing Game modes keeps the confirmed conditions on retry and on reopening', () => {
  const starts = [];
  const { get, explorer, key } = ride('here', conditions => starts.push(conditions));
  const conditions = get('bike-weather');
  get('bike-games').click();
  conditions.value = 'wet';
  get('bike-timed').click();
  get('trail-list').children[0].children[0].click();
  assert.deepEqual(starts, ['valley', 'wet']);
  get('bike-games').click();
  conditions.value = 'sunny';
  get('bike-follow').click();
  get('trails').close();
  key('KeyR');
  assert.ok(explorer.rider.timed);
  assert.equal(starts.at(-1), 'wet');
  get('bike-games').click();
  assert.equal(conditions.value, 'wet');
  assert.equal(get('bike-timed')['aria-pressed'], 'true');
  conditions.value = 'sunny';
  get('bike-free').click();
  get('bike-here').click();
  assert.equal(starts.at(-1), 'sunny');
  assert.ok(!explorer.rider.course);
});

test('a canceled weather edit cannot change a practice retry or the next run from its gate', () => {
  const starts = [];
  const { p, get, key } = ride('follow', conditions => starts.push(conditions));
  key('KeyB');
  const marker = p.practice.weather;
  get('bike-games').click();
  get('bike-weather').value = 'sunny';
  get('trails').click({ target: get('trails') });
  key('KeyR');
  assert.equal(p.practice.weather, marker);
  assert.deepEqual(starts, ['valley', 'valley']);
  get('new-run').click();
  assert.equal(starts.at(-1), 'valley');
});

test('a time trial has no Pace control, automatic inputs or steering towards the trail', () => {
  const { p, get, panel, weather, explorer } = ride();
  assert.ok(!p.trail && p.timed && !p.assist);
  assert.match(get('bike-about').textContent, /steer/i);
  assert.match(get('bike-about').textContent, /brake/i);
  get('bike-assist').click();
  // Put the bike on the outside of a bend. Free ride normally settles
  // onto the trail on release. A racer has to turn the bars to do it.
  p.ground.line = () => ({ trail: p.course, distance: -p.z, curvature: 0.15, heading: 0.3, half: 1.45, offset: -0.5 });
  const heading = p.heading;
  for (const speed of [3, 16]) {
    p.speed = speed;
    p.update(0.6, { ahead: 0, aside: 0 }, weather);
    assert.equal(p.pedal, 0);
    assert.equal(p.brake, 0);
    assert.equal(p.heading, heading);
    assert.equal(p.x, 0);
  }
  panel.update(weather);
  assert.ok(get('bike-assist').hidden && !get('bike-retry').hidden);
  get('bike-retry').click();
  const next = explorer.rider;
  assert.ok(next.timed && !next.assist && !next.started);
  next.update(1, { ahead: -1, aside: 1 }, weather);
  assert.equal(next.time, 0, 'braking at the gate cannot start the clock');
  next.update(0.5, { ahead: 1, aside: 0 }, weather);
  assert.equal(next.time, 0.5);
  get('bike-games').click();
  get('bike-follow').click();
  get('trail-list').children[0].children[0].click();
  assert.ok(explorer.rider.trail && explorer.rider.assist, 'Pace stays on for Follow trail');
});

test('Pause and the P shortcut stop the clock at input time even when the event is handled later', () => {
  const { p, key, get, explorer } = ride();
  const start = p.time;
  explorer.syncTrial(1000);
  key('KeyP', { timeStamp: 1010 });
  assert.ok(p.paused);
  assert.equal(p.time, start + 0.01);
  get('bike-pause').click({ timeStamp: 4990 });
  assert.ok(!p.paused);
  assert.equal(p.race.interval(5000), 0.01);
  p.finished = true;
  key('KeyP', { timeStamp: 5100 });
  assert.ok(!p.paused, 'the shortcut respects the finish');
});

test('leaving the race line costs time, rejoining cannot jump ahead and missing the course cannot score', () => {
  const { p, get, panel, weather, key } = ride();
  const straight = { ahead: 1, aside: 0 };
  p.update(1.5, { ahead: 1, aside: 1 }, weather);
  panel.update(weather);
  assert.ok(Math.abs(p.x) > 3 && p.race.offCourse && !p.finished);
  assert.match(get('bike-cue').textContent, /Off course/);
  assert.ok(get('bike-mark').disabled);
  assert.equal(get('bike-retry').textContent, 'Rejoin');
  const before = p.race.distance, time = p.time;
  p.update(1, straight, weather);
  assert.equal(p.race.distance, before);
  assert.equal(p.time, time + 1);
  key('KeyR');
  assert.ok(p.race.distance < before && !p.race.offCourse && p.timed && p.started);
  assert.ok(!p.speed && !p.x && !p.heading && !p.assist);
  assert.equal(p.time, time + 1);
  p.update(45, straight, weather);
  panel.update(weather);
  assert.ok(p.finished && p.time < 45 && p.race.distance === p.course.length);
  assert.equal(get('bike-progress').style.width, '100%');
  assert.match(get('finish-stats').textContent, /Best/);
});

test('returning to the course between HUD refreshes cannot turn a visible Rejoin into a restart', () => {
  const { p, get, panel, weather, explorer, key } = ride();
  const retry = get('bike-retry');
  const time = p.time;
  p.race.update({ x: p.x + 8, z: p.z });
  panel.update(weather);
  assert.equal(retry.textContent, 'Rejoin');
  p.race.update(p);
  assert.ok(!p.race.offCourse);
  panel.update(weather, false);
  retry.click();
  assert.ok(explorer.rider === p && p.started && p.time === time);
  panel.update(weather);
  assert.equal(retry.textContent, 'Retry');
  key('KeyR');
  assert.equal(explorer.rider.time, 0);
});

test('retrying a race marker restores course progress separately from travel and keeps practice unassisted', () => {
  const { p, key, get, panel, weather, explorer } = ride();
  p.update(0.3, { ahead: 1, aside: 1 }, weather);
  key('KeyB');
  const at = p.race.distance;
  assert.ok(at < p.distance && p.practice && !p.timed);
  p.update(1.7, { ahead: 1, aside: 1 }, weather);
  panel.update(weather);
  assert.ok(p.race.offCourse);
  key('KeyR');
  assert.equal(p.race.distance, at);
  assert.ok(!p.race.offCourse && !p.assist && !p.timed && !p.trail);
  get('new-run').click();
  assert.ok(explorer.rider.timed && !explorer.rider.assist && !explorer.rider.practice);
});

test('a rolling marker under the keys and speed controls applies only on retry, until New run', () => {
  const { p, key, get, panel, weather, explorer } = ride();
  const entry = p.speed, metres = p.distance;
  key('KeyB');
  assert.equal(p.practice.weather.wet, 0.82);
  assert.equal(p.practice.weather.time, 500);
  p.update(1, { ahead: 1, aside: -1 }, weather);
  explorer.held.add('back');
  const later = p.speed;
  get('entry-faster').click();
  assert.equal(p.speed, later);
  key('KeyR');
  assert.equal(p.distance, metres);
  assert.ok(p.speed > entry);
  assert.equal(explorer.held.size, 0);
  assert.equal(explorer.viewer.post.reset, true);
  get('entry-speed').click();
  get('bike-retry').click();
  assert.equal(p.speed, entry);
  panel.update(weather);
  assert.match(get('run-time').textContent, /Practice/);
  get('new-run').click();
  assert.notEqual(explorer.rider, p);
  assert.ok(!explorer.rider.practice && !explorer.rider.started);
});

test('bike shortcuts leave dialogs and browser shortcuts alone, including Escape', () => {
  const { key, p, explorer } = ride();
  key('KeyB', { repeat: true });
  key('KeyB', { ctrlKey: true });
  key('KeyB', { target: { closest: () => true } });
  assert.ok(!p.practice);
  key('Escape', { target: { closest: () => true } });
  assert.equal(explorer.rider, p);
  key('Escape');
  assert.equal(explorer.rider, null);
  key('KeyR');
  assert.equal(explorer.rider, null);
});

test('a marker uses the last simulation tick even between instrument refreshes', () => {
  const { panel, explorer, key, p, get } = ride();
  const hud = get('bike-distance').textContent;
  explorer.viewer.time = 76000;
  panel.update({ wet: 0, wind: [8, 2] }, false);
  assert.equal(get('bike-distance').textContent, hud);
  key('KeyB');
  assert.equal(p.practice.weather.time, 76000);
  assert.equal(p.practice.weather.wet, 0);
  assert.deepEqual(p.practice.weather.wind, [8, 2]);
});

test('the finish photo shows the gate speed and result, with no clock or personal best in practice', () => {
  for (const practice of [false, true]) {
    const { p, key, panel, weather, get } = ride();
    if (practice) key('KeyB');
    p.finished = true;
    panel.update(weather);
    assert.equal(get('bike-finish').hidden, false);
    assert.match(get('finish-speed').textContent, /km\/h/);
    assert.equal(get('finish-time').textContent, practice ? 'Practice' : '0:03.0');
    assert.equal(get('finish-stats').textContent.includes('Best'), !practice);
    key('KeyR');
    assert.ok(get('bike-finish').hidden);
  }
});

test('the practice pin stays at the selected distance until moved or cleared for a new run', () => {
  const { p, key, panel, weather, get } = ride();
  key('KeyB');
  const pin = get('bike-pin');
  assert.equal(pin.hidden, false);
  const start = pin.style.left;
  assert.ok(parseFloat(start) > 0);
  p.update(0.4, { ahead: 1, aside: 0 }, weather);
  panel.update(weather);
  assert.equal(pin.style.left, start);
  key('KeyB');
  assert.ok(parseFloat(pin.style.left) > parseFloat(start));
  get('new-run').click();
  assert.equal(pin.hidden, true);
});
