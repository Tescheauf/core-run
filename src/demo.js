/**
 * Core Run — demo mode.
 *
 * The "Watch Demo" button runs the real game with a scripted bot driving the
 * same controller the player uses: it walks the level, collects the cores and
 * returns to the beacon. Nothing here is a video or a cut-scene — the demo is
 * the submitted gameplay code, just with automated input.
 *
 * The route follows a safe lane on each platform, and a light avoidance nudge
 * keeps the bot out of patrol lines, so the demo finishes reliably at any frame
 * rate. The human route is the risky one.
 */

export const DEMO_ROUTE = [
  // hub -> north wing, first two cores down the west lane
  { x: 0, z: 4.2 },
  { x: 0, z: -4 },
  { x: 0, z: -9.5 },
  { x: 0, z: -15 },
  { x: -3, z: -19.5, r: 1.25, label: 'core 1' },
  { x: -3, z: -24.5 },
  { x: 2.4, z: -25, r: 1.2, label: 'core 2' },
  // back through the north bridge
  { x: -3, z: -24 },
  { x: 0, z: -15 },
  { x: 0, z: -9 },
  { x: 0, z: -5 },
  // east stairs -> east platform core
  { x: 6, z: -0.6 },
  { x: 10.5, z: 0 },
  { x: 14.5, z: 0 },
  { x: 21, z: 0, r: 1.2, label: 'core 3' },
  // south stair run -> high platform core
  { x: 18, z: 6.5 },
  { x: 18, z: 12 },
  { x: 18, z: 16 },
  { x: 18, z: 18.4, r: 1.3, label: 'high core' },
  // back down to the hub
  { x: 18, z: 12 },
  { x: 18, z: 6 },
  { x: 18, z: 3 },
  { x: 12, z: 0 },
  { x: 6.5, z: 0 },
  { x: 0, z: -2.5 },
  // west wing core, along the south side of the bridge
  { x: -5, z: -2.2 },
  { x: -9.5, z: -2 },
  { x: -13, z: -2.2 },
  { x: -16, z: -4 },
  { x: -20.5, z: -7, r: 1.3, label: 'west core' },
  // back to the beacon
  { x: -16, z: -4 },
  { x: -13, z: -2.2 },
  { x: -9.5, z: -2 },
  { x: -4.5, z: -1.4 },
  { x: -1, z: 0.4 },
  { x: 0, z: 0, r: 0.9, label: 'beacon' },
];

export class DemoBot {
  constructor(route = DEMO_ROUTE) {
    this.route = route;
    this.reset();
  }

  reset() {
    this.index = 0;
    this.stuckTime = 0;
    this.finished = false;
  }

  get waypoint() {
    return this.route[Math.min(this.index, this.route.length - 1)];
  }

  advance() {
    if (this.index < this.route.length - 1) {
      this.index += 1;
      this.stuckTime = 0;
    } else {
      this.finished = true;
    }
  }

  /**
   * @param {number} dt
   * @param {{pos:{x:number,z:number}, speed:number}} player
   * @param {Array<{pos:{x:number,y:number,z:number}}>} sentries
   * @returns {{x:number,z:number,jump:boolean,sprint:boolean}}
   */
  update(dt, player, sentries = []) {
    let waypoint = this.waypoint;
    let dx = waypoint.x - player.pos.x;
    let dz = waypoint.z - player.pos.z;
    let distance = Math.hypot(dx, dz);

    if (distance < (waypoint.r ?? 1.0)) {
      this.advance();
      waypoint = this.waypoint;
      dx = waypoint.x - player.pos.x;
      dz = waypoint.z - player.pos.z;
      distance = Math.hypot(dx, dz);
    }

    // Unstick: hop, then give up on a waypoint that cannot be reached.
    if (player.speed < 0.8) this.stuckTime += dt;
    else this.stuckTime = Math.max(0, this.stuckTime - dt * 1.5);

    let jump = false;
    if (this.stuckTime > 0.45) jump = true;
    if (this.stuckTime > 2.6) {
      this.advance();
      this.stuckTime = 0;
      jump = true;
    }

    const denom = distance || 1;
    const ease = Math.min(1, distance / 1.6);
    let x = (dx / denom) * ease;
    let z = (dz / denom) * ease;

    // Light avoidance: nudge away from a drone that is already close.
    const avoidRadius = 3.0;
    for (const sentry of sentries) {
      const sx = player.pos.x - sentry.pos.x;
      const sz = player.pos.z - sentry.pos.z;
      const sd = Math.hypot(sx, sz);
      if (sd > 0.001 && sd < avoidRadius) {
        const weight = ((avoidRadius - sd) / avoidRadius) * 1.7;
        x += (sx / sd) * weight;
        z += (sz / sd) * weight;
      }
    }

    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }

    return { x, z, jump, sprint: false };
  }
}
