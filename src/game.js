/**
 * Core Run — game shell.
 *
 * Owns the state machine (menu / playing / demo / paused / win / fail), the
 * input layer, the chase camera, the HUD wiring and the run loop. The world and
 * the player are plain modules underneath it.
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createWorld } from './world.js';
import { Player, lerpAngle } from './player.js';
import { DemoBot } from './demo.js';

const STATE = {
  MENU: 'menu',
  PLAYING: 'playing',
  DEMO: 'demo',
  PAUSED: 'paused',
  WIN: 'win',
  FAIL: 'fail',
};

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export class Game {
  constructor({ canvas, hud, audio, audioUi }) {
    this.canvas = canvas;
    this.hud = hud;
    this.audio = audio;
    this.audioUi = audioUi;

    this.state = STATE.MENU;
    this.mode = 'playing';
    this.elapsed = 0;
    this.clockTime = 0;
    this.battery = CONFIG.battery.max;
    this.coresCollected = 0;
    this.endTimer = 0;
    this.shake = 0;
    this.manualLookTimer = 0;
    this.jumpLatch = 0;
    this.lastFocusLoss = 0;
    this.debugCounters = { hits: 0, falls: 0, jumps: 0 };

    this.keys = new Set();
    this.camYaw = Math.PI;
    this.camPitch = CONFIG.camera.pitch;
    this.camDist = CONFIG.camera.distance;
    this.smoothTarget = new THREE.Vector3();
    this.cameraTarget = new THREE.Vector3();
    this.tmpVec = new THREE.Vector3();
    this.insideSolid = new THREE.Vector3();
  }

  /* ------------------------------------------------------------- bootstrap */

  init() {
    this._initRenderer();
    this._initScene();
    this._initInput();
    this.hud.buildCores(CONFIG.world.coreTotal);
    this.hud.setCores(0, CONFIG.world.coreTotal);
    this.hud.setBattery(CONFIG.battery.max, CONFIG.battery.max);
    this.hud.setTimer(0);
    this._enterMenu();
    this._loop();
    this.ready = true;
  }

  _initRenderer() {
    this.clock = new THREE.Clock();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x7a5068, 0.0062);

    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.1, 800);
    this.camera.position.set(0, 9, 20);

    window.addEventListener('resize', () => this._onResize());
  }

  _initScene() {
    this.world = createWorld(this.scene);
    this.player = new Player(this.scene);
    this.player.reset(this.world);
    this.bot = new DemoBot();
    this.smoothTarget.copy(this.player.pos).setY(this.player.pos.y + CONFIG.camera.height);
    this.camera.position.copy(this.world.spawn).add(new THREE.Vector3(0, 6, 12));
    this.camera.lookAt(this.smoothTarget);
  }

  /* --------------------------------------------------------------- input */

  _initInput() {
    window.addEventListener('keydown', (event) => this._onKeyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this._onBlur());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._onBlur();
    });

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener('pointerdown', (event) => {
      this.audio.unlock();
      if (event.button !== 0) return;
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      this.canvas.setPointerCapture(event.pointerId);
      this.canvas.style.cursor = 'grabbing';
    });

    this.canvas.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
      this.camYaw -= dx * 0.005;
      this.camPitch = clamp(this.camPitch + dy * 0.0035, CONFIG.camera.minPitch, CONFIG.camera.maxPitch);
      this.manualLookTimer = 1.6;
    });

    const endDrag = (event) => {
      if (!dragging) return;
      dragging = false;
      this.canvas.style.cursor = '';
      if (event.pointerId !== undefined && this.canvas.hasPointerCapture?.(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener(
      'wheel',
      (event) => {
        if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
        event.preventDefault();
        this.camDist = clamp(
          this.camDist + event.deltaY * CONFIG.camera.zoomSpeed * 2.5,
          CONFIG.camera.minDistance,
          CONFIG.camera.maxDistance,
        );
      },
      { passive: false },
    );

    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    // Any first gesture unlocks audio (browser autoplay policy).
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    this._bindButton('btn-start', () => {
      this.audio.unlock();
      this.startRun();
    });
    this._bindButton('btn-demo', () => {
      this.audio.unlock();
      this.startDemo();
    });
    this._bindButton('demo-stop', () => this.quitToMenu());
    this._bindButton('btn-resume', () => this.resume());
    this._bindButton('btn-restart', () => this.restart());
    this._bindButton('btn-pause-menu', () => this.quitToMenu());
    this._bindButton('btn-again', () => this.restart());
    this._bindButton('btn-end-demo', () => this.startDemo());
    this._bindButton('btn-end-menu', () => this.quitToMenu());
    this._bindButton('btn-mute', () => {
      this.audio.unlock();
      this.audioUi.paint();
    });
  }

  _bindButton(id, handler) {
    const element = document.getElementById(id);
    if (element) element.addEventListener('click', () => {
      this.audio.uiClick();
      handler();
    });
  }

  _onKeyDown(event) {
    if (event.repeat && !MOVE_KEYS.has(event.code)) return;
    this.audio.unlock();

    if (MOVE_KEYS.has(event.code)) event.preventDefault();

    // Latch a jump request briefly so a fast tap is never lost between frames.
    if (event.code === 'Space') this.jumpLatch = 0.16;

    if (event.code === 'Escape' || event.code === 'KeyP') {
      event.preventDefault();
      this.togglePause();
      return;
    }

    if (event.code === 'KeyM') {
      const muted = this.audio.toggleMute();
      this.audioUi.paint();
      this.hud.toast(muted ? 'Sound muted' : 'Sound on', { duration: 1200 });
      return;
    }

    if (event.code === 'KeyR' && (this.state === STATE.PLAYING || this.state === STATE.PAUSED || this.state === STATE.WIN || this.state === STATE.FAIL)) {
      this.restart();
      return;
    }

    this.keys.add(event.code);
  }

  _onBlur() {
    this.keys.clear();
    if (this.state === STATE.PLAYING || this.state === STATE.DEMO) this.pause();
  }

  _onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /* --------------------------------------------------------------- states */

  _enterMenu() {
    this.state = STATE.MENU;
    this.mode = 'playing';
    this.world.reset();
    this.player.reset(this.world);
    this.coresCollected = 0;
    this.battery = CONFIG.battery.max;
    this.elapsed = 0;
    this.endTimer = 0;
    this.jumpLatch = 0;
    this.shake = 0;
    this.hud.hideToast();
    this.hud.showHud(false);
    this.hud.showScreen('menu');
    this.hud.setDemoBadge(false);
    this.hud.setCores(0, CONFIG.world.coreTotal);
    this.hud.setBattery(CONFIG.battery.max, CONFIG.battery.max);
    this.hud.setTimer(0);
    this.hud.setObjective('Recover the five power cores');
    this.audio.setDanger(0);
    this.camDist = 13;
    this.camPitch = 0.4;
  }

  _beginRun(mode) {
    this.mode = mode;
    this.state = mode === 'demo' ? STATE.DEMO : STATE.PLAYING;
    this.world.reset();
    this.player.reset(this.world);
    this.bot.reset();
    this.coresCollected = 0;
    this.battery = CONFIG.battery.max;
    this.elapsed = 0;
    this.endTimer = 0;
    this.shake = 0;
    this.jumpLatch = 0;
    this.debugCounters = { hits: 0, falls: 0, jumps: 0 };
    this.camYaw = this.player.heading + Math.PI;
    this.camPitch = mode === 'demo' ? CONFIG.demo.cameraPitch : CONFIG.camera.pitch;
    this.camDist = mode === 'demo' ? CONFIG.demo.cameraDistance : CONFIG.camera.distance;
    this.manualLookTimer = 0;

    this.hud.showHud(true);
    this.hud.showScreen(null);
    this.hud.setDemoBadge(mode === 'demo');
    this.hud.setCores(0, CONFIG.world.coreTotal);
    this.hud.setBattery(CONFIG.battery.max, CONFIG.battery.max);
    this.hud.setTimer(0);
    this.hud.setObjective('Recover the five power cores', false);
    this.hud.fadeHints(11000);
    this.hud.toast(mode === 'demo' ? 'Demo running — automated play' : 'Collect 5 cores, then return to the beacon', {
      duration: 2600,
    });
    this.smoothTarget.copy(this.player.center);
  }

  startRun() {
    this._beginRun('playing');
  }

  startDemo() {
    this._beginRun('demo');
  }

  restart() {
    // Always start a fresh human run, even if the previous run was the demo.
    this._beginRun('playing');
  }

  pause() {
    if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
    this.pauseReturnState = this.state;
    this.state = STATE.PAUSED;
    this.keys.clear();
    this.hud.showScreen('pause');
    this.hud.setDemoBadge(false);
    this.audio.setDanger(0);
  }

  resume() {
    if (this.state !== STATE.PAUSED) return;
    this.state = this.pauseReturnState || STATE.PLAYING;
    this.hud.showScreen(null);
    this.hud.setDemoBadge(this.state === STATE.DEMO);
    this.lastFocusLoss = performance.now();
  }

  togglePause() {
    if (this.state === STATE.PLAYING || this.state === STATE.DEMO) this.pause();
    else if (this.state === STATE.PAUSED) this.resume();
  }

  quitToMenu() {
    this._enterMenu();
    this.hud.setMenuNote('Press Start Run when you are ready.', false);
  }

  /* ----------------------------------------------------------------- loop */

  _loop = () => {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.clockTime += dt;
    this._update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  _update(dt) {
    if (this.state === STATE.PAUSED) {
      this.audio.danger?.update(dt);
      return;
    }

    const running = this.state === STATE.PLAYING || this.state === STATE.DEMO;
    const demo = this.state === STATE.DEMO;

    if (this.manualLookTimer > 0) this.manualLookTimer = Math.max(0, this.manualLookTimer - dt);
    if (this.jumpLatch > 0) this.jumpLatch = Math.max(0, this.jumpLatch - dt);

    // World ambience keeps moving in the menu so the background feels alive.
    this.world.update(running ? dt : dt * 0.6, this.clockTime);

    let cmd = { x: 0, z: 0, jump: false, sprint: false };

    if (running) {
      this.elapsed += dt;
      cmd = demo ? this.bot.update(dt, this.player, this.world.sentries) : this._humanCommand();

      if (!demo) this._applyCameraLook(dt);

      this.player.update(dt, cmd, this.world.solids);
      if (this.player.justJumped) {
        this.audio.jump();
        this.debugCounters.jumps += 1;
      }
      if (this.player.justLanded) this.audio.land();
      if (this.player.onGround && this.player.speed > 2.4) this.audio.footstep(this.player.speed);

      this._updateBattery(dt, cmd);
      this._updatePickups();
      this._updateSentries(dt);
      this._updateFall();

      if (this.coresCollected >= CONFIG.world.coreTotal) this._checkWin();
      if (this.battery <= 0) this._fail();
    } else {
      // Menu / end screens: idle player, no physics.
      this.player.syncModel(dt, 0);
      this.audio.setDanger(0);
    }

    if ((this.state === STATE.WIN || this.state === STATE.FAIL) && this.mode === 'demo' && this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) {
        this._enterMenu();
        this.hud.setMenuNote('Demo finished — press Start Run to play, or Watch Demo again.', true);
      }
    }

    this.audio.danger?.update(dt);
    this._updateCamera(dt);
  }

  /* ---------------------------------------------------------------- input */

  _humanCommand() {
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    // Camera-relative movement.
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    const rx = -fz;
    const rz = fx;

    let x = fx * forward + rx * strafe;
    let z = fz * forward + rz * strafe;
    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }

    return {
      x,
      z,
      jump: this.keys.has('Space') || this.jumpLatch > 0,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      forward,
    };
  }

  _applyCameraLook(dt) {
    if (this.keys.has('KeyQ')) {
      this.camYaw += dt * 2.2;
      this.manualLookTimer = 1.2;
    }
    if (this.keys.has('KeyE')) {
      this.camYaw -= dt * 2.2;
      this.manualLookTimer = 1.2;
    }
  }

  /* ------------------------------------------------------------ mechanics */

  _updateBattery(dt, cmd) {
    const sprinting = Boolean(cmd.sprint) && this.player.speed > 3;
    const drain = CONFIG.battery.baseDrain + (sprinting ? CONFIG.battery.sprintDrain : 0);
    this.battery = Math.max(0, this.battery - drain * dt);
    this.hud.setBattery(this.battery, CONFIG.battery.max);
    this.hud.setTimer(this.elapsed);

    if (this.battery < CONFIG.battery.lowThreshold) this.audio.lowBattery();
  }

  _updatePickups() {
    const center = this.player.center;
    for (const core of this.world.cores) {
      if (core.collected) continue;
      if (center.distanceTo(core.group.position) > CONFIG.core.pickupRadius) continue;

      core.setCollected(true);
      this.coresCollected += 1;
      this.world.fx.burst(core.group.position, 0x6ff2ff, 30, 4.2);
      this.audio.collect(this.coresCollected);
      this.hud.setCores(this.coresCollected, CONFIG.world.coreTotal);

      if (this.coresCollected >= CONFIG.world.coreTotal) {
        this.world.beacon.setActive(true);
        this.audio.beaconOnline();
        this.hud.setObjective('Beacon online — return to the beacon', true);
        this.hud.toast('All cores secured — get back to the beacon!', { duration: 3000 });
        this.world.fx.burst(this.world.beacon.position.clone().setY(1.2), 0x9d8bff, 40, 5);
      } else {
        this.hud.setObjective(`Recover the five power cores — ${this.coresCollected}/5`, false);
        this.hud.toast(`Power core secured — ${this.coresCollected}/${CONFIG.world.coreTotal}`, { duration: 1800 });
      }
    }
  }

  _updateSentries(dt) {
    let nearest = Infinity;
    for (const sentry of this.world.sentries) {
      const distance = this.player.center.distanceTo(sentry.pos);
      nearest = Math.min(nearest, distance);
      if (this.player.invulnerable > 0 || distance > CONFIG.sentry.hitRadius) continue;

      const dx = this.player.pos.x - sentry.pos.x;
      const dz = this.player.pos.z - sentry.pos.z;
      const length = Math.hypot(dx, dz) || 1;
      this.player.vel.x += (dx / length) * CONFIG.sentry.knockbackHorizontal;
      this.player.vel.z += (dz / length) * CONFIG.sentry.knockbackHorizontal;
      this.player.vel.y = Math.max(this.player.vel.y, CONFIG.sentry.knockbackVertical);
      this.player.onGround = false;
      this.player.invulnerable = CONFIG.sentry.invulnerableTime;

      this.battery = Math.max(0, this.battery - CONFIG.battery.hitDamage);
      this.hud.setBattery(this.battery, CONFIG.battery.max);
      this.hud.flashHit();
      this.hud.toast('Sentry hit — battery drained', { warn: true });
      this.audio.hit();
      this.shake = 0.55;
      this.debugCounters.hits += 1;
      this.world.fx.burst(sentry.pos.clone(), 0xff4b6a, 16, 3.2);
    }

    // Danger hum rises as an enemy gets close (0 = safe, 1 = on top of us).
    this.audio.setDanger(clamp(1 - nearest / 9, 0, 1) * 0.85);
  }

  _updateFall() {
    if (this.player.pos.y > CONFIG.world.fallLimit) return;
    this.player.pos.copy(this.world.spawn);
    this.player.vel.set(0, 0, 0);
    this.player.onGround = true;
    this.player.invulnerable = 1.0;
    this.battery = Math.max(0, this.battery - CONFIG.battery.fallCost);
    this.hud.setBattery(this.battery, CONFIG.battery.max);
    this.hud.toast('Fell off the vault — respawned at the beacon (−8% battery)', { warn: true });
    this.audio.fall();
    this.shake = 0.35;
    this.debugCounters.falls += 1;
    if (this.battery <= 0) this._fail();
  }

  _checkWin() {
    if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
    const beacon = this.world.beacon;
    const distance = Math.hypot(this.player.pos.x - beacon.position.x, this.player.pos.z - beacon.position.z);
    if (distance > beacon.radius || this.player.pos.y > beacon.position.y + 2.2) return;
    this._win();
  }

  _win() {
    this.state = STATE.WIN;
    this.keys.clear();
    const timeText = formatTime(this.elapsed);
    const score = Math.max(
      0,
      Math.round(1200 - this.elapsed * 4 - (CONFIG.battery.max - this.battery) * 3 + this.coresCollected * 40),
    );

    this.world.fx.burst(this.world.beacon.position.clone().setY(1.4), 0x6ff2ff, 60, 6);
    this.audio.win();
    this.audio.setDanger(0);
    this.hud.setDemoBadge(false);
    this.hud.showScreen('end');
    this.hud.showEnd({
      won: true,
      timeText,
      cores: this.coresCollected,
      total: CONFIG.world.coreTotal,
      battery: this.battery,
      score,
      showDemoButton: this.mode !== 'demo',
    });

    if (this.mode === 'demo') {
      this.endTimer = CONFIG.demo.returnToMenuDelay;
      this.hud.setMenuNote('Demo finished — press Start Run to play, or Watch Demo again.', true);
      document.getElementById('end-text').textContent = 'Demo complete. Returning to the menu…';
    }
  }

  _fail() {
    if (this.state !== STATE.PLAYING && this.state !== STATE.DEMO) return;
    this.state = STATE.FAIL;
    this.keys.clear();
    this.audio.fail();
    this.audio.setDanger(0);
    this.hud.setDemoBadge(false);
    this.hud.showScreen('end');
    this.hud.showEnd({
      won: false,
      timeText: formatTime(this.elapsed),
      cores: this.coresCollected,
      total: CONFIG.world.coreTotal,
      battery: this.battery,
      score: 0,
      showDemoButton: this.mode !== 'demo',
    });
    if (this.mode === 'demo') {
      this.endTimer = CONFIG.demo.returnToMenuDelay;
      document.getElementById('end-text').textContent = 'Demo ended early. Returning to the menu…';
    }
  }

  /* --------------------------------------------------------------- camera */

  _updateCamera(dt) {
    const target = this.tmpVec.copy(this.player.pos);
    target.y += CONFIG.camera.height;

    if (this.state === STATE.MENU) {
      // Slow orbit over the vault so the menu shows the actual level.
      const yaw = this.clockTime * 0.075;
      const distance = 17;
      const pitch = 0.4;
      const focus = this.world.beacon.position.clone().setY(1.6);
      const desired = new THREE.Vector3(
        focus.x + Math.sin(yaw) * Math.cos(pitch) * distance,
        Math.max(4.5, focus.y + Math.sin(pitch) * distance),
        focus.z + Math.cos(yaw) * Math.cos(pitch) * distance,
      );
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 1.5));
      this.smoothTarget.lerp(focus, 1 - Math.exp(-dt * 2));
      this.camera.lookAt(this.smoothTarget);
      return;
    }

    const demo = this.state === STATE.DEMO || (this.mode === 'demo' && (this.state === STATE.WIN || this.state === STATE.FAIL));

    if (demo) {
      this.camYaw = this.player.heading + Math.PI + Math.sin(this.clockTime * 0.35) * 0.22;
      this.camPitch = CONFIG.demo.cameraPitch;
    } else if (this.manualLookTimer <= 0 && this.player.speed > 2) {
      const forwardX = -Math.sin(this.camYaw);
      const forwardZ = -Math.cos(this.camYaw);
      const moveLength = this.player.speed || 1;
      const dot = (this.player.vel.x * forwardX + this.player.vel.z * forwardZ) / moveLength;
      if (dot > 0.72) this.camYaw = lerpAngle(this.camYaw, this.player.heading + Math.PI, 1 - Math.exp(-dt * CONFIG.camera.followLag));
    }

    const distance = this._cameraDistance(target);
    const cosPitch = Math.cos(this.camPitch);
    const offset = new THREE.Vector3(
      Math.sin(this.camYaw) * cosPitch * distance,
      Math.sin(this.camPitch) * distance,
      Math.cos(this.camYaw) * cosPitch * distance,
    );

    const desired = target.clone().add(offset);
    const follow = 1 - Math.exp(-dt * 9);
    this.camera.position.lerp(desired, follow);
    this.camera.position.y = Math.max(this.camera.position.y, target.y - 2.2);
    this.smoothTarget.lerp(target, 1 - Math.exp(-dt * 13));

    if (this.shake > 0.001) {
      this.shake *= Math.exp(-dt * 7);
      const amount = this.shake * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * amount;
      this.camera.position.y += (Math.random() - 0.5) * amount;
      this.camera.position.z += (Math.random() - 0.5) * amount;
    }

    this.camera.lookAt(this.smoothTarget);
  }

  /** Shorten the boom when a platform is between the camera and the player. */
  _cameraDistance(target) {
    const cosPitch = Math.cos(this.camPitch);
    const dir = new THREE.Vector3(
      Math.sin(this.camYaw) * cosPitch,
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * cosPitch,
    );
    let allowed = this.camDist;
    const sample = new THREE.Vector3();
    for (let t = 0.2; t <= 1.0001; t += 0.1) {
      sample.copy(target).addScaledVector(dir, this.camDist * t);
      if (this._insideAnySolid(sample)) {
        allowed = Math.max(1.6, this.camDist * (t - 0.1));
        break;
      }
    }
    return allowed;
  }

  _insideAnySolid(point) {
    const pad = 0.28;
    for (const box of this.world.solids) {
      if (
        point.x > box.min.x - pad &&
        point.x < box.max.x + pad &&
        point.y > box.min.y - pad &&
        point.y < box.max.y + pad &&
        point.z > box.min.z - pad &&
        point.z < box.max.z + pad
      ) {
        return true;
      }
    }
    return false;
  }

  /* ---------------------------------------------------------------- debug */

  /** Snapshot used by the automated check script (see tools/check-game.mjs). */
  debugState() {
    return {
      state: this.state,
      mode: this.mode,
      elapsed: Number(this.elapsed.toFixed(2)),
      battery: Number(this.battery.toFixed(1)),
      cores: this.coresCollected,
      beaconActive: this.world.beacon.active,
      position: [Number(this.player.pos.x.toFixed(2)), Number(this.player.pos.y.toFixed(2)), Number(this.player.pos.z.toFixed(2))],
      counters: { ...this.debugCounters },
      demoWaypoint: this.bot.index,
      demoFinished: this.bot.finished,
    };
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
