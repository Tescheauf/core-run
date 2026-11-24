/**
 * Core Run — tuning constants.
 * Everything a designer would want to tweak lives here.
 */

export const CONFIG = {
  player: {
    radius: 0.42,          // horizontal collision radius (m)
    height: 1.7,           // collision height (m)
    speed: 6.0,            // walk speed (m/s)
    sprintMultiplier: 1.5,
    accel: 46,             // ground acceleration (m/s^2)
    airAccel: 18,
    friction: 34,          // ground deceleration with no input
    jumpSpeed: 8.4,
    gravity: 26,
    maxFallSpeed: 34,
    stepHeight: 0.62,      // auto step-up (stairs)
    stepDown: 0.55,        // auto step-down so stairs feel smooth
    coyoteTime: 0.12,
    jumpBuffer: 0.12,
  },

  battery: {
    max: 100,
    baseDrain: 0.72,       // per second while alive
    sprintDrain: 1.05,     // extra per second while sprinting
    hitDamage: 22,
    fallCost: 8,
    lowThreshold: 25,
    critThreshold: 12,
  },

  sentry: {
    hitRadius: 1.05,
    knockbackHorizontal: 7.5,
    knockbackVertical: 3.0,
    invulnerableTime: 1.6,
  },

  core: {
    pickupRadius: 1.55,
  },

  beacon: {
    radius: 2.4,
  },

  camera: {
    fov: 62,
    distance: 6.8,
    minDistance: 4.0,
    maxDistance: 13,
    pitch: 0.32,
    minPitch: 0.08,
    maxPitch: 1.05,
    height: 1.5,
    followLag: 2.6,
    zoomSpeed: 0.0016,
  },

  demo: {
    cameraDistance: 7.9,
    cameraPitch: 0.34,
    returnToMenuDelay: 4.5,
  },

  world: {
    fallLimit: -16,
    coreTotal: 5,
  },
};
