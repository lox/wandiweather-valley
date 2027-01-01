// Mystic's start gates, on-bike instruments and single-feature practice.
import { Practice, recordRun } from './bike-practice.js';
import { TimeTrial } from './bike-trial.js';
import { bendSpeed } from './downhill.js';
import { clamp } from './maths.js';
import { LOW_START, START } from './places.js';

const grades = { green: 'Easy', blue: 'Intermediate', black: 'Difficult', double: 'Expert' };
const falls = { impact: 'Collision', washout: 'Washout', landing: 'Hard landing' };
const metres = n => n >= 1000 ? `${(n / 1000).toFixed(2)} km` : `${Math.round(n)} m`;
const progress = ({ trail, distance }) => `${100 * (distance - trail.start) / (trail.length - trail.start)}%`;
const elapsed = s => {
  const tenths = Math.floor(s * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
};

// Give about two seconds' notice of the next lip or hairpin. Scan
// further for a brake warning if stopping would take longer than that.
function cue(p, path, wet) {
  if (p.paused) return 'Paused';
  if (p.fall && p.recovery > 0.8) return falls[p.fall.kind];
  if (p.race?.offCourse) return p.practice ? 'Off course · Retry' : 'Off course · Rejoin';
  if (p.backing || p.reverse) return 'Backing up';
  if (p.recovery || (p.walk && !p.pushing)) return 'Remounting…';
  if (p.blocked) return 'Too steep · Turn across the slope';
  if (p.pushing) return `Pushing · ${Math.round(Math.tan(p.pitch) * 100)}% grade`;
  if (p.dropping) return `Drop · ${metres(p.height)} to ground`;
  if (p.airborne && p.airTime >= 0.1) return `Air · ${p.airTime.toFixed(1)} s`;
  if (p.frontSlip > 0.55) return 'Front slipping · Ease off';
  if (p.charge) return `Hop · ${Math.round(100 * p.charge)}%`;
  if (Math.abs(p.dab) > 0.35) return 'Foot out';
  if (p.wheelie > 0.06 && !p.airborne) return 'Wheelie';
  if (path) {
    const { trail, distance, direction = 1 } = path;
    const notice = Math.max(16, p.speed * 2.3);
    const braking = 4.5 - 2 * wet;
    const reaction = 0.5 * p.speed;
    const stop = reaction + p.speed ** 2 / (2 * braking);
    const reach = p.assist ? notice : Math.max(notice, Math.min(65, stop));
    const lip = direction > 0 && trail.features.find(f => f.distance >= distance && f.distance < distance + notice);
    for (let d = 2; d < reach; d++) {
      if (lip && lip.distance < distance + d) return `${lip.type} · ${metres(lip.distance - distance)}`;
      const s = distance + direction * d;
      if (s < 0 || s > trail.length) break;
      const bend = trail.at(s);
      if (Math.abs(bend.curvature) < 0.005) continue;
      const side = direction * bend.curvature > 0 ? 'Right' : 'Left';
      // Judge the apex as well as the entrance. Gravity changes both the
      // speed during a half-second reaction and the braking distance.
      const apex = trail.at(s + direction * 3);
      const target = apex.curvature * bend.curvature > 0
        ? Math.min(bendSpeed(bend, wet), bendSpeed(apex, wet)) : bendSpeed(bend, wet);
      const downhill = 9.81 * clamp((p.y - p.height - bend.y) / d, -0.3, 0.35);
      const deceleration = Math.max(1.25, braking - downhill);
      const approach = Math.max(0, p.speed + 0.5 * downhill);
      const room = Math.max(0, d - reaction);
      const brake = !p.assist && approach ** 2 > target ** 2 + 2 * deceleration * room;
      if (!brake && (d >= notice || Math.abs(bend.curvature) < 0.09)) continue;
      return `${brake ? 'Brake · ' : ''}${side} · ${metres(d)}`;
    }
  }
  if (p.skid > 0.1) return 'Sliding';
  if (p.brake > 0.2) return 'Braking';
  if (p.tuck > 0.6) return 'Tucked';
  return '';
}

export function bikePanel(explorer, onStart, page = document) {
  const $ = id => page.getElementById(id);
  const say = (id, value) => {
    if ($(id).textContent !== value) $(id).textContent = value;
  };
  const { viewer } = explorer;
  const dialog = $('trails');
  const best = new Map();
  const scores = new Map();
  let weather, time, entrySpeed, lastLine, markerLine;
  let assist = true, selection = 'free', showingRejoin = false;
  let conditions = 'valley';

  function start(trail, mode, here) {
    dialog.close();
    if (mode === 'follow') explorer.startRide(trail, assist);
    else if (mode === 'timed') explorer.startRide(null, false, { ...trail.at(trail.start), race: new TimeTrial(trail) });
    else explorer.startRide(null, false, here ?? trail?.at(trail.start));
    const p = explorer.rider;
    entrySpeed = null;
    lastLine = markerLine = null;
    showingRejoin = false;
    $('bike-entry').hidden = $('bike-finish').hidden = $('bike-pin').hidden = true;
    $('bike-assist').hidden = !p.trail;
    $('bike-bar').hidden = !p.course;
    $('bike-line').className = 'cond ' + (p.course?.grade ?? 'free');
    say('bike-line', p.course?.name ?? 'Free ride');
    say('new-run', p.course ? 'New run' : 'End practice');
    onStart(conditions);
    $('view').focus();
  }

  // Only choosing a trailhead or Free ride here confirms the weather.
  const choose = trail => {
    conditions = $('bike-weather').value;
    start(trail, selection);
  };
  for (const t of viewer.trails) {
    const row = page.createElement('li');
    const button = page.createElement('button');
    const detail = page.createElement('small');
    const score = page.createElement('span');
    const description = page.createElement('span');
    button.className = t.grade;
    button.title = grades[t.grade];
    detail.textContent = `${t.style} · ${metres(t.length - t.start)} · ↓ ${metres(t.drop)}`;
    description.append(t.name, detail);
    score.textContent = grades[t.grade];
    scores.set(t.id, score);
    button.append(description, score);
    button.addEventListener('click', () => choose(t));
    row.append(button);
    $('trail-list').append(row);
  }
  const descriptions = {
    free: 'Ride from here or choose a Mystic trailhead. Steer anywhere, at your own pace.',
    follow: 'The bike steers along the trail while you pick your line. With Pace on, it also pedals and brakes for you.',
    timed: 'You steer, pedal and brake. Pedal to start the clock and ride between the finish posts to stop it. Mark switches to practice.',
  };
  const select = mode => {
    selection = mode;
    for (const id of Object.keys(descriptions)) $('bike-' + id).setAttribute('aria-pressed', id === mode);
    $('bike-here').hidden = mode !== 'free';
    say('bike-about', descriptions[mode]);
    for (const t of viewer.trails) {
      scores.get(t.id).textContent = mode === 'timed' && best.has(t.id) ? elapsed(best.get(t.id)) : grades[t.grade];
    }
  };
  for (const mode of Object.keys(descriptions)) $('bike-' + mode).addEventListener('click', () => select(mode));
  const open = id => {
    // Only the bare ?bike shortcut redirects the opening panorama to
    // clear dirt. A live switch from flight drops at the player's feet.
    if (id === '' && explorer.mode === 'fly') {
      const { x, z } = viewer.camera.position;
      if ([START, LOW_START].some(p => x === p.x && z === -p.north)) id = 'flight-school';
    }
    start(viewer.trails.find(t => t.id === id), 'free');
  };
  const games = () => {
    explorer.release();
    $('bike-weather').value = conditions;
    select(explorer.rider.race ? 'timed' : explorer.rider.trail ? 'follow' : 'free');
    dialog.showModal();
  };
  $('bike').addEventListener('click', () => explorer.rider ? games() : open());
  $('bike-games').addEventListener('click', games);
  $('bike-here').addEventListener('click', () => choose());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  // Native dialogs restore focus to their opener. The next Space belongs
  // to the bike even when the last thing clicked was Help or the mixer.
  page.addEventListener('close', e => {
    if (explorer.rider && e.target.tagName === 'DIALOG') $('view').focus();
  }, true);
  // Shortcuts share the button handler so the original input timestamp
  // survives even when a long frame delays event delivery.
  const action = (id, fn) => {
    const button = $(id);
    const run = e => {
      if (button.disabled) return;
      fn(explorer.rider, e);
      $('view').focus();
    };
    button.addEventListener('click', run);
    return run;
  };
  const camera = action('bike-camera', () => explorer.switchView());
  action('bike-assist', p => { if (p.trail) assist = p.assist = !p.assist; });
  const pause = action('bike-pause', (p, e) => {
    if (p.finished) return;
    explorer.release();
    p.paused = !p.paused;
    explorer.syncTrial(e.timeStamp);
  });
  const restart = p => start(p.course, p.race ? 'timed' : 'follow');
  const currentLine = p => p.ground.line?.(p.x, p.z, p.heading);
  const canRejoin = (p, line) => lastLine && !line && !p.airborne && p.distance - lastLine.odometer <= 60;
  action('new-run', p => {
    if (p.course) return restart(p);
    p.practice = null;
    $('bike-entry').hidden = true;
  });
  const retry = action('bike-retry', p => {
    if (!p.practice) {
      if (p.race?.offCourse) {
        explorer.release();
        p.rejoin();
        viewer.post.reset = true;
        return;
      }
      // The bike can get back on course between instrument refreshes.
      // A click on Rejoin must never discard the current time.
      if (p.race && showingRejoin) return;
      if (p.course) return restart(p);
      if (!showingRejoin || !canRejoin(p, currentLine(p))) return;
      const { trail, distance, direction } = lastLine;
      const at = trail.at(Math.max(trail.leadIn ?? 0, distance - 7 * direction));
      if (direction < 0) at.heading += Math.PI;
      return start(null, 'free', at);
    }
    explorer.release();
    p.practice.retry(entrySpeed);
    lastLine = markerLine;
    if (p.trail) assist = p.assist;
    viewer.post.reset = true;
    $('bike-finish').hidden = true;
  });

  const adjust = delta => {
    const recorded = explorer.rider.practice.entry.speed * 3.6;
    entrySpeed = delta ? clamp(Math.round(entrySpeed ?? recorded) + delta, 0, 80) : null;
    say('entry-speed', `${entrySpeed ?? recorded.toFixed(1)} km/h`);
    $('entry-speed').title = `Restore recorded speed (${recorded.toFixed(1)} km/h)`;
    $('entry-slower').disabled = entrySpeed === 0;
    $('entry-faster').disabled = entrySpeed === 80;
  };
  const mark = action('bike-mark', p => {
    if (!Practice.canMark(p)) return;
    new Practice(p, weather, time);
    markerLine = lastLine;
    if (p.course) {
      $('bike-pin').style.left = progress(p.race ?? p);
      $('bike-pin').hidden = false;
    }
    $('bike-entry').hidden = false;
    adjust(0);
  });
  action('entry-faster', () => adjust(1));
  action('entry-slower', () => adjust(-1));
  action('entry-speed', () => adjust(0));

  for (const [id, key] of [['bike-hop', 'up'], ['bike-dab', 'dab']]) {
    const button = $(id);
    // A native click has no duration. Hold until key-up, just as with a pointer.
    let pressed;
    const releaseKey = () => {
      if (pressed) explorer.held.delete(key);
      pressed = null;
    };
    button.addEventListener('keydown', e => {
      if ((e.code !== 'Space' && e.code !== 'Enter') || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (pressed || e.repeat || button.disabled) return;
      pressed = e.code;
      explorer.held.add(key);
    });
    button.addEventListener('keyup', e => { if (e.code === pressed) releaseKey(); });
    button.addEventListener('blur', releaseKey);
    button.addEventListener('pointerdown', e => {
      button.setPointerCapture(e.pointerId);
      explorer.held.add(key);
    });
    button.addEventListener('lostpointercapture', () => {
      explorer.held.delete(key);
      if (page.activeElement === button) $('view').focus();
    });
  }
  const keys = { KeyV: camera, KeyB: mark, KeyR: retry, KeyP: pause };
  page.addEventListener('keydown', e => {
    if (!explorer.rider || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('dialog[open]')) return;
    if (e.code === 'Escape') explorer.takeOff();
    keys[e.code]?.(e);
  });

  function update(state, refresh = true) {
    const p = explorer.rider;
    // Marker snapshots need the actual simulation frame, even during
    // fast playback when the instruments lag by minutes of valley time.
    weather = state;
    time = viewer.time;
    const disabled = !Practice.canMark(p);
    if ($('bike-mark').disabled !== disabled) $('bike-mark').disabled = disabled;
    const offBike = Boolean(p.walk || p.fall);
    if ($('bike-hop').disabled !== offBike) $('bike-hop').disabled = $('bike-dab').disabled = offBike;
    const finish = p.finished && $('bike-finish').hidden;
    if (!refresh && !finish) return;
    const { trail, distance } = p.race ?? p;
    const { practice } = p;
    const line = !trail && currentLine(p);
    const ridingAlong = line && Math.abs(line.offset) <= line.half && Math.abs(line.heading - p.heading) < 0.65;
    if (ridingAlong && !p.airborne && !p.recovery) lastLine = { ...line, odometer: distance };
    showingRejoin = !practice && (p.race?.offCourse || canRejoin(p, line));
    const surface = state.wet > 0.6 ? 'Wet' : state.wet > 0.2 ? 'Damp' : 'Dry';
    const speed = p.dropping ? Math.hypot(p.speed, p.vy) : p.reverse || p.speed;
    say('bike-speed', Math.round(speed * 3.6).toString());
    const location = trail ? metres(trail.length - distance) + ' left' : ridingAlong && line.trail.name;
    say('bike-distance', location ? `${location} · ${surface}` : surface);
    if (trail) $('bike-progress').style.width = progress(p.race ?? p);
    $('bike-retry').hidden = !trail && !practice && !showingRejoin;
    say('bike-retry', showingRejoin ? 'Rejoin' : 'Retry');
    $('bike-retry').title = showingRejoin ? 'Return to the trail (R)' : 'Retry from marker or start gate (R)';
    $('run-time').hidden = !p.timed && !practice;
    say('run-time', practice ? `Practice · ${metres(practice.distance - (trail?.start ?? 0))}` : p.timed ? elapsed(p.time) : '');
    say('bike-assist', p.assist ? 'Pace on' : 'Pace off');
    say('bike-camera', explorer.rideView.firstPerson ? 'Chase' : 'Rider');
    say('bike-pause', p.paused ? 'Resume' : 'Pause');
    $('bike-pause').disabled = p.finished;
    if (finish) {
      const fastest = recordRun(best, p);
      const stats = [`${Math.round(p.topSpeed * 3.6)} km/h peak`, `${p.bestAir.toFixed(1)} s air`, `${p.crashes} ${p.crashes === 1 ? 'fall' : 'falls'}`];
      if (fastest != null) {
        stats.unshift(`Best ${elapsed(fastest)}`);
      }
      say('finish-speed', `${trail.name} · ${Math.round(p.speed * 3.6)} km/h at the line`);
      say('finish-time', practice ? 'Practice' : p.timed ? elapsed(p.time) : 'Trail complete');
      say('finish-stats', stats.join(' · '));
      $('bike-finish').hidden = false;
    }
    const path = trail ? p.race ?? p : ridingAlong && line;
    say('bike-cue', p.finished ? '' : p.started ? cue(p, path, state.wet) : 'Pedal with W or drag up');
  }
  return { open, update };
}
