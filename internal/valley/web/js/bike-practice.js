// One rolling start per ride. Keep the physical state at a simulation tick,
// never the fraction of a pending frame or any input held after that tick.
export class Practice {
  static canMark(rider) {
    return rider.started && !rider.airborne && !rider.recovery && !rider.walk && !rider.backing && !rider.finished && !rider.race?.offCourse;
  }

  constructor(rider, weather, time) {
    this.rider = rider;
    this.distance = rider.race?.distance ?? rider.distance;
    this.weather = { ...weather, wind: [...weather.wind], time };
    this.entry = {};
    for (const key of [
      'x', 'y', 'z', 'heading', 'distance', 'offset', 'speed', 'sideSpeed', 'vy', 'pitch', 'lean', 'steer',
      'fork', 'shock', 'forkRate', 'shockRate', 'load', 'wheel', 'rearWheel', 'crank', 'pedal', 'brake', 'tuck', 'charge',
      'height', 'roughness', 'skid', 'impact', 'target', 'assist', 'line', 'bank', 'dab', 'yawSlip', 'frontSlip',
      'stand', 'setback', 'sprint', 'seal', 'tread',
      'wheelie', 'liftRate', 'frontSpeed', 'frontImpact',
    ]) this.entry[key] = rider[key];
    rider.practice = this;
  }

  retry(kmh) {
    const { rider, entry } = this;
    const speed = kmh == null ? entry.speed : kmh / 3.6;
    const sideSpeed = kmh == null ? entry.sideSpeed : entry.speed ? speed * (entry.sideSpeed / entry.speed) : 0;
    Object.assign(rider, entry, {
      speed, sideSpeed,
      started: true, finished: false, paused: false, airborne: false, recovery: 0, pending: 0,
      fall: null, pendingHit: 0, pushing: false, blocked: false, walk: 0, stride: 0, remount: 0,
      reverse: 0, backing: 0, brakeHeld: false, strike: null,
      ticks: 0, crashes: 0, airTime: 0, bestAir: 0, topSpeed: speed, retry: rider.retry + 1,
    });
    rider.race?.reset(this.distance, rider);
  }
}

export function recordRun(best, rider) {
  if (!rider.timed || !rider.finished) return null;
  const id = rider.course.id;
  const time = Math.min(best.get(id) ?? Infinity, rider.time);
  best.set(id, time);
  return time;
}
