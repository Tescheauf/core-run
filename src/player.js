/**
 * Core Run — player.
 *
 * A small arcade character controller: capsule-ish AABB against axis-aligned
 * platform boxes, auto step-up for stairs, coyote time and a jump buffer so the
 * controls feel forgiving. The robot model and its walk animation are built
 * from primitives at runtime.
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';

const P = CONFIG.player;
const EPS = 1e-4;

function approach(current, target, maxDelta) {
  if (current < target) return Math.min(current + maxDelta, target);
  return Math.max(current - maxDelta, target);
}

function damp(current, target, lambda, dt) {
  return target + (current - target) * Math.exp(-lambda * dt);
}

export class Player {
  constructor(scene) {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.heading = 0;
    this.onGround = false;
    this.coyote = 0;
    this.jumpBufferTimer = 0;
    this.walkPhase = 0;
    this.invulnerable = 0;
    this.speed = 0;
    this.justJumped = false;
    this.justLanded = false;

    this.rig = buildPlayerModel();
    scene.add(this.rig.group);
    this.syncModel(0, 0);
  }

  reset(world) {
    this.pos.copy(world.spawn);
    this.vel.set(0, 0, 0);
    this.heading = world.spawnHeading;
    this.onGround = true;
    this.coyote = P.coyoteTime;
    this.jumpBufferTimer = 0;
    this.invulnerable = 0;
    this.walkPhase = 0;
    this.speed = 0;
    this.justJumped = false;
    this.justLanded = false;
    this.rig.group.visible = true;
    this.syncModel(0, 0);
  }

  get center() {
    return new THREE.Vector3(this.pos.x, this.pos.y + 0.9, this.pos.z);
  }

  /**
   * @param {number} dt seconds
   * @param {{x:number,z:number,jump:boolean,sprint:boolean}} cmd world-space intent
   * @param {Array<{min:THREE.Vector3,max:THREE.Vector3}>} solids
   */
  update(dt, cmd, solids) {
    this.justJumped = false;
    this.justLanded = false;
    const wasOnGround = this.onGround;

    /* ---------------------------------------------------------- intent */
    let dirX = cmd.x || 0;
    let dirZ = cmd.z || 0;
    const dirLength = Math.hypot(dirX, dirZ);
    if (dirLength > 1) {
      dirX /= dirLength;
      dirZ /= dirLength;
    }
    const hasInput = dirLength > 0.001;

    const topSpeed = P.speed * (cmd.sprint ? P.sprintMultiplier : 1) * Math.min(1, dirLength);
    const targetVx = dirX * topSpeed;
    const targetVz = dirZ * topSpeed;
    const accel = (this.onGround ? P.accel : P.airAccel) * dt;

    if (hasInput) {
      this.vel.x = approach(this.vel.x, targetVx, accel);
      this.vel.z = approach(this.vel.z, targetVz, accel);
    } else if (this.onGround) {
      this.vel.x = approach(this.vel.x, 0, P.friction * dt);
      this.vel.z = approach(this.vel.z, 0, P.friction * dt);
    }

    /* ------------------------------------------------------------ jump */
    this.jumpBufferTimer = cmd.jump ? P.jumpBuffer : Math.max(0, this.jumpBufferTimer - dt);
    this.coyote = this.onGround ? P.coyoteTime : Math.max(0, this.coyote - dt);
    if (this.jumpBufferTimer > 0 && this.coyote > 0) {
      this.vel.y = P.jumpSpeed;
      this.onGround = false;
      this.coyote = 0;
      this.jumpBufferTimer = 0;
      this.justJumped = true;
    }

    /* --------------------------------------------------------- gravity */
    this.vel.y = Math.max(-P.maxFallSpeed, this.vel.y - P.gravity * dt);

    /* -------------------------------------------------------- movement */
    const fallSpeed = this.vel.y;
    this.pos.x += this.vel.x * dt;
    this._resolveAxis('x', solids);
    this.pos.z += this.vel.z * dt;
    this._resolveAxis('z', solids);
    this.pos.y += this.vel.y * dt;
    this._resolveAxis('y', solids);

    this._updateSupport(solids);

    if (this.onGround && !wasOnGround && fallSpeed < -1.5) this.justLanded = true;
    if (this.onGround && this.vel.y < 0) this.vel.y = 0;

    /* ---------------------------------------------------------- facing */
    if (hasInput) {
      const targetHeading = Math.atan2(dirX, dirZ);
      this.heading = lerpAngle(this.heading, targetHeading, Math.min(1, dt * 12));
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.walkPhase += this.speed * dt * 2.6;
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);

    this.syncModel(dt, this.speed);
  }

  /* ------------------------------------------------------------ collision */

  _overlaps(box) {
    const r = P.radius;
    const h = P.height;
    return (
      this.pos.x + r > box.min.x + EPS &&
      this.pos.x - r < box.max.x - EPS &&
      this.pos.z + r > box.min.z + EPS &&
      this.pos.z - r < box.max.z - EPS &&
      this.pos.y + h > box.min.y + EPS &&
      this.pos.y < box.max.y - EPS
    );
  }

  _resolveAxis(axis, solids) {
    const r = P.radius;
    const h = P.height;
    for (const box of solids) {
      if (!this._overlaps(box)) continue;

      if (axis === 'y') {
        if (this.vel.y <= 0) {
          this.pos.y = box.max.y;
          this.vel.y = 0;
          this.onGround = true;
        } else {
          this.pos.y = box.min.y - h;
          this.vel.y = 0;
        }
        continue;
      }

      // Walking into a low ledge: step up instead of stopping.
      const rise = box.max.y - this.pos.y;
      if (this.vel.y <= 0.2 && rise > 0 && rise <= P.stepHeight) {
        this.pos.y = box.max.y;
        this.vel.y = 0;
        this.onGround = true;
        continue;
      }

      const pushPositive = this.pos[axis] > (box.min[axis] + box.max[axis]) / 2;
      if (pushPositive) {
        this.pos[axis] = box.max[axis] + r + EPS;
      } else {
        this.pos[axis] = box.min[axis] - r - EPS;
      }
      if (axis === 'x') this.vel.x = 0;
      else this.vel.z = 0;
    }
  }

  _updateSupport(solids) {
    const r = P.radius - 0.03;
    let bestTop = -Infinity;

    for (const box of solids) {
      if (this.pos.x + r <= box.min.x || this.pos.x - r >= box.max.x) continue;
      if (this.pos.z + r <= box.min.z || this.pos.z - r >= box.max.z) continue;
      const top = box.max.y;
      if (top <= this.pos.y + 0.06 && top > bestTop) bestTop = top;
    }

    if (bestTop === -Infinity) {
      this.onGround = false;
      return;
    }

    // Snap to the surface when it is at most one step below the feet. This
    // keeps stair descents smooth instead of bouncing down every step.
    const drop = this.pos.y - bestTop;
    const snap = this.onGround ? P.stepDown + 0.08 : 0.02;
    if (drop <= snap) {
      this.pos.y = bestTop;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
  }

  /* -------------------------------------------------------------- visual */

  syncModel(dt, speed) {
    const { group, legs, arms, torso, visor, thrusters } = this.rig;
    group.position.copy(this.pos);
    group.rotation.y = this.heading;

    const moving = Math.min(1, speed / P.speed);
    const stride = Math.sin(this.walkPhase) * 0.62 * moving;
    const stride2 = Math.sin(this.walkPhase + Math.PI) * 0.62 * moving;

    if (this.onGround) {
      legs[0].rotation.x = damp(legs[0].rotation.x, stride, 18, dt || 1);
      legs[1].rotation.x = damp(legs[1].rotation.x, stride2, 18, dt || 1);
      arms[0].rotation.x = damp(arms[0].rotation.x, -stride * 0.7, 16, dt || 1);
      arms[1].rotation.x = damp(arms[1].rotation.x, -stride2 * 0.7, 16, dt || 1);
    } else {
      legs[0].rotation.x = damp(legs[0].rotation.x, -0.45, 10, dt || 1);
      legs[1].rotation.x = damp(legs[1].rotation.x, 0.25, 10, dt || 1);
      arms[0].rotation.x = damp(arms[0].rotation.x, -0.9, 10, dt || 1);
      arms[1].rotation.x = damp(arms[1].rotation.x, -0.9, 10, dt || 1);
    }

    const bob = this.onGround ? Math.abs(Math.sin(this.walkPhase * 2)) * 0.035 * moving : 0.02;
    torso.position.y = 0.02 + bob;
    group.position.y = this.pos.y + bob * 0.4;
    group.rotation.z = damp(group.rotation.z, -this.vel.x * 0.012 * Math.cos(this.heading), 8, dt || 1);

    visor.material.emissiveIntensity = 2.2 + Math.sin(this.walkPhase * 2.2) * 0.25;

    const airborne = this.onGround ? 0 : 1;
    for (const thruster of thrusters) {
      thruster.material.opacity = damp(thruster.material.opacity, airborne ? 0.85 : 0.18, 8, dt || 1);
      thruster.scale.y = damp(thruster.scale.y, airborne ? 1.5 : 0.75, 8, dt || 1);
    }

    // Blink while invulnerable.
    if (this.invulnerable > 0) {
      group.visible = Math.floor(this.invulnerable * 18) % 2 === 0;
    } else {
      group.visible = true;
    }
  }
}

export function lerpAngle(from, to, t) {
  let delta = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * t;
}

/* ---------------------------------------------------------------- model */

function buildPlayerModel() {
  const group = new THREE.Group();
  group.name = 'player';

  const shell = new THREE.MeshStandardMaterial({ color: 0xe4ecf8, roughness: 0.38, metalness: 0.45, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3448, roughness: 0.5, metalness: 0.65, flatShading: true });
  const accent = new THREE.MeshStandardMaterial({ color: 0x123844, emissive: 0x4fe6ff, emissiveIntensity: 1.8, roughness: 0.3, metalness: 0.2 });
  const visorMaterial = new THREE.MeshStandardMaterial({ color: 0x06181f, emissive: 0x7ef9ff, emissiveIntensity: 2.4, roughness: 0.12, metalness: 0.4 });

  const torso = new THREE.Group();
  group.add(torso);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.46, 6, 14), shell);
  chest.position.y = 1.02;
  chest.castShadow = true;
  torso.add(chest);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.1, 12), dark);
  collar.position.y = 1.36;
  collar.castShadow = true;
  torso.add(collar);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), accent);
  core.position.set(0, 1.05, 0.27);
  torso.add(core);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.4), dark);
  belt.position.y = 0.72;
  torso.add(belt);

  // Head
  const head = new THREE.Group();
  head.position.y = 1.56;
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.38, 0.44), shell);
  skull.castShadow = true;
  head.add(skull);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.06), visorMaterial);
  visor.position.set(0, 0.02, 0.23);
  head.add(visor);

  const earGeometry = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeometry, dark);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(side * 0.26, 0.02, 0);
    head.add(ear);
  }

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), dark);
  antenna.position.set(0.12, 0.28, -0.04);
  head.add(antenna);
  const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), accent);
  antennaTip.position.set(0.12, 0.4, -0.04);
  head.add(antennaTip);

  // Backpack + thrusters
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.18), dark);
  pack.position.set(0, 1.1, -0.28);
  pack.castShadow = true;
  torso.add(pack);

  // Small light vents on the pack keep the character readable from behind.
  for (const side of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.03), accent);
    vent.position.set(side * 0.11, 1.12, -0.38);
    torso.add(vent);
  }

  const packLight = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), accent);
  packLight.position.set(0, 1.34, -0.3);
  torso.add(packLight);

  const thrusters = [];
  const thrusterMaterial = () =>
    new THREE.MeshBasicMaterial({
      color: 0x6ff2ff,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.12, 8), dark);
    nozzle.position.set(side * 0.12, 0.85, -0.3);
    torso.add(nozzle);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.42, 8, 1, true), thrusterMaterial());
    flame.position.set(side * 0.12, 0.6, -0.3);
    flame.rotation.x = Math.PI;
    torso.add(flame);
    thrusters.push(flame);
  }

  // Arms
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 1.3, 0);
    torso.add(shoulder);

    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), dark);
    pad.castShadow = true;
    shoulder.add(pad);

    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 4, 10), shell);
    arm.position.y = -0.26;
    arm.castShadow = true;
    shoulder.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), dark);
    hand.position.y = -0.46;
    shoulder.add(hand);

    shoulder.rotation.z = side * 0.12;
    arms.push(shoulder);
  }

  // Legs
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.15, 0.66, 0);
    group.add(hip);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.32, 4, 10), shell);
    leg.position.y = -0.22;
    leg.castShadow = true;
    hip.add(leg);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.34), dark);
    foot.position.set(0, -0.47, 0.05);
    foot.castShadow = true;
    hip.add(foot);

    legs.push(hip);
  }

  group.scale.setScalar(0.95);
  return { group, torso, head, visor, legs, arms, thrusters };
}
