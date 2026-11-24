/**
 * Core Run — the world.
 *
 * Everything here is generated in code: no model, texture or audio files are
 * loaded from outside the submitted folder. The level is a small "sky vault":
 * a hub platform with a beacon, two side platforms and one high platform,
 * linked by bridges and stairs.
 *
 * The module returns a plain data/entity object that the game loop drives:
 *   solids   — axis-aligned boxes used for player collision
 *   cores    — five collectible power cores
 *   sentries — patrolling hazards
 *   beacon   — the return point that wins the run
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';

/* ------------------------------------------------------------- helpers */

const rand = (min, max) => min + Math.random() * (max - min);

function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSoftTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0.0, '#f0a267');
  grad.addColorStop(0.12, '#d97f6b');
  grad.addColorStop(0.3, '#8a4f72');
  grad.addColorStop(0.52, '#3d2a5c');
  grad.addColorStop(0.75, '#161a3c');
  grad.addColorStop(1.0, '#080b20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** Jittered low-poly rock, used for platform undersides and scenery. */
function makeRockGeometry(radius, detail = 1, jitter = 0.22) {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const position = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < position.count; i += 1) {
    vertex.fromBufferAttribute(position, i);
    // Weld duplicates so shared corners move together and stay watertight.
    const key = `${vertex.x.toFixed(3)}|${vertex.y.toFixed(3)}|${vertex.z.toFixed(3)}`;
    let offset = seen.get(key);
    if (!offset) {
      offset = new THREE.Vector3(rand(-jitter, jitter), rand(-jitter, jitter), rand(-jitter, jitter)).multiplyScalar(radius);
      seen.set(key, offset);
    }
    position.setXYZ(i, vertex.x + offset.x, vertex.y + offset.y, vertex.z + offset.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Push vertices around a little so primitives look hand-cut rather than CAD. */
function jitterGeometry(geometry, amount) {
  const position = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < position.count; i += 1) {
    vertex.fromBufferAttribute(position, i);
    const key = `${vertex.x.toFixed(2)}|${vertex.y.toFixed(2)}|${vertex.z.toFixed(2)}`;
    let offset = seen.get(key);
    if (!offset) {
      offset = new THREE.Vector3(rand(-amount, amount), rand(-amount, amount), rand(-amount, amount));
      seen.set(key, offset);
    }
    position.setXYZ(i, vertex.x + offset.x, vertex.y + offset.y, vertex.z + offset.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/* --------------------------------------------------------- level layout */

const SLABS = [
  // hub
  { x: 0, top: 0, z: 0, w: 16, d: 16, style: 'platform' },
  // north wing
  { x: 0, top: 0, z: -11.75, w: 5, d: 7.5, style: 'bridge' },
  { x: 0, top: 0, z: -22, w: 13, d: 13, style: 'platform' },
  // east wing: four steps from the hub up to the east platform
  { x: 8.75, top: 0.4, z: 0, w: 1.5, d: 6, style: 'step' },
  { x: 10.25, top: 0.8, z: 0, w: 1.5, d: 6, style: 'step' },
  { x: 11.75, top: 1.2, z: 0, w: 1.5, d: 6, style: 'step' },
  { x: 13.25, top: 1.6, z: 0, w: 1.5, d: 6, style: 'step' },
  { x: 20, top: 1.6, z: 0, w: 12, d: 12, style: 'platform' },
  // high platform reached by a stair run going south from the east platform
  ...Array.from({ length: 8 }, (_, i) => ({
    x: 18,
    top: 1.6 + 0.45 * (i + 1),
    z: 6.4375 + 0.875 * i,
    w: 4,
    d: 0.875,
    style: 'step',
  })),
  { x: 18, top: 5.2, z: 18, w: 10, d: 10, style: 'platform' },
  // west wing
  { x: -11, top: 0, z: -3, w: 6, d: 5, style: 'bridge' },
  { x: -20, top: 0, z: -6, w: 12, d: 12, style: 'platform' },
];

const CORE_SPOTS = [
  { x: -3, y: 0.95, z: -19.5 },
  { x: 2.4, y: 0.95, z: -25 },
  { x: 21, y: 2.55, z: 0 },
  { x: -20.5, y: 0.95, z: -7 },
  { x: 18, y: 6.15, z: 18 },
];

// Patrol lanes are kept to the outside edges of each platform so the level has
// a readable "safe lane" for the scripted demo while still being dangerous to
// explore.
const SENTRY_PATROLS = [
  { a: { x: 5.6, y: 1.05, z: -17.5 }, b: { x: 5.6, y: 1.05, z: -26.5 }, speed: 3.4, phase: 0.0 },
  { a: { x: 15.5, y: 2.65, z: -4.8 }, b: { x: 24.5, y: 2.65, z: -4.8 }, speed: 4.0, phase: 1.3 },
  { a: { x: -5, y: 1.05, z: -4.6 }, b: { x: -13, y: 1.05, z: -4.6 }, speed: 3.2, phase: 0.6 },
  { a: { x: 14.2, y: 6.25, z: 14.5 }, b: { x: 14.2, y: 6.25, z: 21.5 }, speed: 4.2, phase: 2.1 },
];

/* ---------------------------------------------------------------- world */

export function createWorld(scene) {
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const solids = [];
  const glowTexture = makeGlowTexture();
  const softTexture = makeSoftTexture();

  const materials = {
    top: new THREE.MeshStandardMaterial({ color: 0x6f7a95, roughness: 0.86, metalness: 0.08, flatShading: true }),
    panel: new THREE.MeshStandardMaterial({ color: 0x515b73, roughness: 0.9, metalness: 0.06, flatShading: true }),
    rock: new THREE.MeshStandardMaterial({ color: 0x5c6683, roughness: 0.94, metalness: 0.05, flatShading: true }),
    rockDark: new THREE.MeshStandardMaterial({ color: 0x3d465f, roughness: 0.98, metalness: 0.02, flatShading: true }),
    trim: new THREE.MeshStandardMaterial({
      color: 0x0b2733,
      emissive: 0x3fe6ff,
      emissiveIntensity: 1.6,
      roughness: 0.35,
      metalness: 0.2,
      flatShading: true,
    }),
    trimWarm: new THREE.MeshStandardMaterial({
      color: 0x2a1d10,
      emissive: 0xffa94d,
      emissiveIntensity: 1.35,
      roughness: 0.4,
      metalness: 0.2,
      flatShading: true,
    }),
    metal: new THREE.MeshStandardMaterial({ color: 0x2b3242, roughness: 0.42, metalness: 0.85, flatShading: true }),
    coreCrystal: new THREE.MeshStandardMaterial({
      color: 0x1ba8d8,
      emissive: 0x37e8ff,
      emissiveIntensity: 2.4,
      roughness: 0.15,
      metalness: 0.1,
      flatShading: true,
    }),
    beaconDim: new THREE.MeshStandardMaterial({
      color: 0x123a4a,
      emissive: 0x1f7f96,
      emissiveIntensity: 0.55,
      roughness: 0.4,
      metalness: 0.3,
    }),
    beaconHot: new THREE.MeshStandardMaterial({
      color: 0x1a4c5c,
      emissive: 0x6ff2ff,
      emissiveIntensity: 2.6,
      roughness: 0.3,
      metalness: 0.3,
    }),
    shard: new THREE.MeshStandardMaterial({
      color: 0x6d4fa8,
      emissive: 0x9b7bff,
      emissiveIntensity: 1.2,
      roughness: 0.3,
      metalness: 0.1,
      flatShading: true,
    }),
  };

  /* ------------------------------------------------------------- sky/light */

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 20),
    new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }),
  );
  root.add(sky);

  const starPositions = new Float32Array(1200 * 3);
  for (let i = 0; i < 1200; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(rand(0.1, 1));
    const r = rand(240, 340);
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, color: 0xd8ecff, transparent: true, opacity: 0.85, fog: false }),
  );
  root.add(stars);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(16, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffeedd, fog: false, toneMapped: false }),
  );
  moon.position.set(-120, 78, -210);
  root.add(moon);

  const moonGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture, color: 0xffd9b8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  moonGlow.scale.setScalar(150);
  moonGlow.position.copy(moon.position);
  root.add(moonGlow);

  const hemi = new THREE.HemisphereLight(0xa9c4ff, 0x4a3550, 1.05);
  root.add(hemi);

  const ambient = new THREE.AmbientLight(0x6b7cb0, 0.3);
  root.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffd9b8, 2.2);
  keyLight.position.set(34, 52, 26);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -46;
  keyLight.shadow.camera.right = 46;
  keyLight.shadow.camera.top = 46;
  keyLight.shadow.camera.bottom = -46;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 160;
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.03;
  root.add(keyLight);
  root.add(keyLight.target);

  const fillLight = new THREE.DirectionalLight(0x8fb0ff, 1.0);
  fillLight.position.set(-40, 18, -30);
  root.add(fillLight);

  /* ------------------------------------------------------------- platforms */

  function addSolids(slab) {
    const halfW = slab.w / 2;
    const halfD = slab.d / 2;
    const bottom = slab.top - 3;
    solids.push({
      min: new THREE.Vector3(slab.x - halfW, bottom, slab.z - halfD),
      max: new THREE.Vector3(slab.x + halfW, slab.top, slab.z + halfD),
    });
  }

  function makePlatform(slab) {
    const group = new THREE.Group();
    const thickness = slab.style === 'step' ? 0.5 : 0.6;
    const trim = slab.style === 'step' ? materials.trimWarm : materials.trim;

    const top = new THREE.Mesh(new THREE.BoxGeometry(slab.w, thickness, slab.d), materials.top);
    top.position.set(slab.x, slab.top - thickness / 2, slab.z);
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    if (slab.style !== 'step') {
      // One tapered rock mass under the slab plus a couple of small boulders.
      // Everything is anchored so its top stays below the walkable surface.
      const small = Math.min(slab.w, slab.d);
      const coneDepth = Math.max(2.4, small * 0.42);
      const coneGeometry = new THREE.CylinderGeometry(small * 0.46, small * 0.12, coneDepth, 9, 2);
      const cone = new THREE.Mesh(jitterGeometry(coneGeometry, small * 0.03), materials.rock);
      cone.position.set(slab.x, slab.top - thickness - coneDepth / 2 + 0.05, slab.z);
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);

      const rockCount = slab.style === 'bridge' ? 2 : 3;
      for (let i = 0; i < rockCount; i += 1) {
        const radius = rand(0.55, 1.15) * Math.min(1, small / 10);
        const scale = rand(1.0, 1.5);
        const rock = new THREE.Mesh(makeRockGeometry(radius, 1, 0.3), materials.rockDark);
        rock.scale.set(rand(1.1, 1.6), scale, rand(1.1, 1.6));
        rock.position.set(
          slab.x + rand(-slab.w * 0.3, slab.w * 0.3),
          slab.top - thickness - radius * scale - 0.25,
          slab.z + rand(-slab.d * 0.3, slab.d * 0.3),
        );
        rock.castShadow = true;
        group.add(rock);
      }

      // Glowing edge strips make the walkable surface readable from a distance.
      const inset = 0.06;
      const railY = slab.top - 0.03;
      const strips = [
        { w: slab.w, d: 0.09, x: slab.x, z: slab.z - slab.d / 2 + inset },
        { w: slab.w, d: 0.09, x: slab.x, z: slab.z + slab.d / 2 - inset },
        { w: 0.09, d: slab.d, x: slab.x - slab.w / 2 + inset, z: slab.z },
        { w: 0.09, d: slab.d, x: slab.x + slab.w / 2 - inset, z: slab.z },
      ];
      for (const strip of strips) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(strip.w, 0.06, strip.d), trim);
        bar.position.set(strip.x, railY, strip.z);
        group.add(bar);
      }

      // Inset landing-pad frame: gives the large surfaces some readable detail.
      if (slab.w > 8 && slab.d > 8) {
        const inset = 1.6;
        const frameWidth = 0.12;
        const frameY = slab.top + 0.008;
        const innerW = slab.w - inset * 2;
        const innerD = slab.d - inset * 2;
        const bars = [
          { w: innerW, d: frameWidth, x: slab.x, z: slab.z - innerD / 2 },
          { w: innerW, d: frameWidth, x: slab.x, z: slab.z + innerD / 2 },
          { w: frameWidth, d: innerD, x: slab.x - innerW / 2, z: slab.z },
          { w: frameWidth, d: innerD, x: slab.x + innerW / 2, z: slab.z },
        ];
        for (const bar of bars) {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(bar.w, 0.014, bar.d), materials.panel);
          frame.position.set(bar.x, frameY, bar.z);
          frame.receiveShadow = true;
          group.add(frame);
        }
      } else if (slab.style === 'bridge') {
        // Two cross seams along a walkway.
        for (const offset of [-slab.d * 0.22, slab.d * 0.22]) {
          const seam = new THREE.Mesh(new THREE.BoxGeometry(slab.w, 0.014, 0.1), materials.panel);
          seam.position.set(slab.x, slab.top + 0.008, slab.z + offset);
          group.add(seam);
        }
      }
    } else {
      const nose = new THREE.Mesh(new THREE.BoxGeometry(slab.w, 0.04, slab.d), trim);
      nose.position.set(slab.x, slab.top + 0.01, slab.z);
      group.add(nose);
    }

    return group;
  }

  for (const slab of SLABS) {
    addSolids(slab);
    root.add(makePlatform(slab));
  }

  /* --------------------------------------------------------- scenery bits */

  // Distant floating islands for depth.
  for (let i = 0; i < 16; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const distance = rand(48, 150);
    const radius = rand(4, 13);
    const island = new THREE.Mesh(makeRockGeometry(radius, 1, 0.32), materials.rockDark);
    island.position.set(Math.cos(angle) * distance, rand(-24, 26), Math.sin(angle) * distance);
    island.scale.set(rand(1, 1.7), rand(0.8, 1.6), rand(1, 1.7));
    island.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    root.add(island);

    if (Math.random() > 0.55) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.22, 0), materials.shard);
      shard.position.copy(island.position).add(new THREE.Vector3(0, radius * 1.1, 0));
      shard.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      root.add(shard);
    }
  }

  // Small crystals scattered on the platforms.
  const shardSpots = [
    [-6.6, 0, -6.6], [6.6, 0, -6.6], [-6.6, 0, 6.6], [6.4, 0, 6.4],
    [-6.2, 0, -19], [6.2, 0, -25], [15.5, 1.6, 5], [24.5, 1.6, -5],
    [-25, 0, -11], [-24.5, 0, -1], [14, 5.2, 22], [22, 5.2, 14],
  ];
  for (const [x, top, z] of shardSpots) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.22, 0.4), 0), materials.shard);
    shard.position.set(x, top + rand(0.3, 0.5), z);
    shard.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
    shard.castShadow = true;
    root.add(shard);
  }

  // Cloud layer far below the vault.
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: softTexture,
    color: 0xd9b9d6,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    fog: false,
  });
  for (let i = 0; i < 18; i += 1) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(rand(50, 130), rand(40, 90)), cloudMat);
    plane.rotation.x = -Math.PI / 2;
    plane.rotation.z = rand(0, Math.PI);
    plane.position.set(rand(-150, 150), rand(-34, -18), rand(-150, 150));
    clouds.add(plane);
  }
  root.add(clouds);

  /* -------------------------------------------------------------- beacon */

  const BEACON_POS = new THREE.Vector3(0, 0, 0);
  const beaconGroup = new THREE.Group();
  beaconGroup.position.copy(BEACON_POS);
  root.add(beaconGroup);

  const beaconRingMat = materials.beaconDim.clone();
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.09, 10, 48), beaconRingMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.06;
  beaconGroup.add(beaconRing);

  const beaconDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.15, 48),
    new THREE.MeshBasicMaterial({
      color: 0x6ff2ff,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  beaconDisc.rotation.x = -Math.PI / 2;
  beaconDisc.position.y = 0.04;
  beaconGroup.add(beaconDisc);

  // Outer decal ring anchors the beacon to the floor.
  const beaconDecal = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.045, 6, 64), beaconRingMat);
  beaconDecal.rotation.x = -Math.PI / 2;
  beaconDecal.position.y = 0.035;
  beaconGroup.add(beaconDecal);

  const beaconPillars = [];
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    const pillar = new THREE.Group();
    pillar.position.set(Math.cos(angle) * 1.95, 0, Math.sin(angle) * 1.95);
    pillar.rotation.y = -angle;

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.5, 0.2), materials.metal);
    post.position.y = 0.75;
    post.castShadow = true;
    pillar.add(post);

    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), beaconRingMat);
    cap.position.y = 1.62;
    pillar.add(cap);

    beaconGroup.add(pillar);
    beaconPillars.push(cap);
  }

  const beaconColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 2.15, 14, 28, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x6ff2ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beaconColumn.position.y = 7;
  beaconGroup.add(beaconColumn);

  const beaconLight = new THREE.PointLight(0x6ff2ff, 0, 24, 2);
  beaconLight.position.y = 1.8;
  beaconGroup.add(beaconLight);

  const beaconHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture, color: 0x6ff2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  beaconHalo.scale.setScalar(9);
  beaconHalo.position.y = 1.6;
  beaconGroup.add(beaconHalo);

  const beaconRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.05, 8, 40), beaconRingMat);
  beaconRing2.position.y = 3.2;
  beaconRing2.rotation.x = Math.PI / 2;
  beaconGroup.add(beaconRing2);

  let beaconActive = false;
  function setBeaconActive(active) {
    beaconActive = active;
    beaconRingMat.color.setHex(active ? 0x1a4c5c : 0x123a4a);
    beaconRingMat.emissive.setHex(active ? 0x6ff2ff : 0x1f7f96);
    beaconRingMat.emissiveIntensity = active ? 2.6 : 0.55;
    beaconColumn.material.opacity = active ? 0.14 : 0;
    beaconHalo.material.opacity = active ? 0.6 : 0;
    beaconLight.intensity = active ? 22 : 0;
    beaconDisc.material.opacity = active ? 0.26 : 0.12;
  }
  setBeaconActive(false);

  /* --------------------------------------------------------------- cores */

  const cores = CORE_SPOTS.map((spot, index) => {
    const group = new THREE.Group();
    group.position.set(spot.x, spot.y, spot.z);
    group.name = `core-${index}`;

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), materials.coreCrystal);
    crystal.castShadow = true;
    group.add(crystal);

    const inner = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xeaffff, toneMapped: false }),
    );
    group.add(inner);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.024, 6, 28), materials.trim);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture, color: 0x4fe8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    glow.scale.setScalar(2.6);
    group.add(glow);

    const light = new THREE.PointLight(0x45e5ff, 6, 8, 2);
    group.add(light);

    // Tall light beam so a player can spot the next core from across the vault.
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.22, 7, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x6ff2ff,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        fog: false,
      }),
    );
    beam.position.y = 3.4;
    group.add(beam);

    root.add(group);

    return {
      index,
      group,
      crystal,
      ring,
      glow,
      light,
      beam,
      base: new THREE.Vector3(spot.x, spot.y, spot.z),
      collected: false,
      setCollected(value) {
        this.collected = value;
        this.group.visible = !value;
      },
      update(time) {
        const bob = Math.sin(time * 1.7 + index * 1.3) * 0.16;
        this.group.position.y = this.base.y + bob;
        this.crystal.rotation.y = time * 1.1 + index;
        this.crystal.rotation.x = Math.sin(time * 0.8 + index) * 0.15;
        this.ring.rotation.z = time * 1.8 + index;
        this.ring.rotation.x = Math.PI / 2 + Math.sin(time * 0.9 + index) * 0.25;
        this.glow.material.opacity = 0.65 + Math.sin(time * 2.4 + index) * 0.18;
        this.beam.material.opacity = 0.16 + Math.sin(time * 2 + index) * 0.05;
      },
    };
  });

  /* ------------------------------------------------------------- sentries */

  const sentries = SENTRY_PATROLS.map((patrol, index) => {
    const group = new THREE.Group();
    group.name = `sentry-${index}`;

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 14), materials.metal);
    body.castShadow = true;
    group.add(body);

    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.055, 8, 30),
      new THREE.MeshStandardMaterial({ color: 0x3a0f18, emissive: 0xff3b57, emissiveIntensity: 2.0, roughness: 0.4, metalness: 0.3 }),
    );
    band.rotation.x = Math.PI / 2;
    group.add(band);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x40060f, emissive: 0xff2d4d, emissiveIntensity: 3, roughness: 0.3 }),
    );
    eye.position.set(0, 0.05, 0.34);
    group.add(eye);

    const eyeGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture, color: 0xff3b57, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    eyeGlow.scale.setScalar(1.5);
    eyeGlow.position.set(0, 0.05, 0.36);
    group.add(eyeGlow);

    const finGeometry = new THREE.BoxGeometry(0.5, 0.06, 0.18);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(finGeometry, materials.metal);
      fin.position.set(side * 0.42, -0.06, 0);
      fin.rotation.z = side * 0.35;
      group.add(fin);
    }

    root.add(group);

    const a = new THREE.Vector3(patrol.a.x, patrol.a.y, patrol.a.z);
    const b = new THREE.Vector3(patrol.b.x, patrol.b.y, patrol.b.z);
    const length = a.distanceTo(b);
    const pos = new THREE.Vector3().copy(a);
    const dir = new THREE.Vector3();
    let facing = 0;
    let hover = 0;

    return {
      index,
      group,
      pos,
      phase: patrol.phase,
      reset() {
        hover = 0;
        group.position.copy(a);
        pos.copy(a);
      },
      update(dt, time, paused = false) {
        // Ping-pong along the patrol. Phase offsets keep the drones out of sync.
        const cycle = (time * patrol.speed) / length + patrol.phase;
        const t = cycle % 2;
        const u = t < 1 ? t : 2 - t;
        pos.lerpVectors(a, b, u);
        dir.subVectors(b, a).normalize().multiplyScalar(t < 1 ? 1 : -1);

        if (!paused) hover += dt;
        const bob = Math.sin(time * 2.1 + patrol.phase) * 0.16;
        group.position.set(pos.x, pos.y + bob + Math.sin(hover * 1.4) * 0.02, pos.z);
        pos.y = group.position.y;

        facing = Math.atan2(dir.x, dir.z);
        group.rotation.y += (facing - group.rotation.y) * Math.min(1, dt * 6);
        band.rotation.z = time * 2.6 + index;
        band.rotation.x = Math.PI / 2 + Math.sin(time * 1.3 + index) * 0.4;
        eyeGlow.material.opacity = 0.6 + Math.sin(time * 5 + index) * 0.25;
      },
    };
  });

  /* ----------------------------------------------------------- particles */

  const fx = createFx(root, glowTexture);

  /* -------------------------------------------------------------- update */

  function update(dt, time) {
    for (const core of cores) if (!core.collected) core.update(time);
    for (const sentry of sentries) sentry.update(dt, time);

    // Beacon idle motion; the column brightens when the beacon is online.
    beaconRing.rotation.z = time * 0.45;
    beaconRing2.rotation.z = -time * 0.7;
    beaconRing2.rotation.y = Math.sin(time * 0.6) * 0.3;
    for (let i = 0; i < beaconPillars.length; i += 1) {
      beaconPillars[i].rotation.y = time * 1.2 + i;
      beaconPillars[i].position.y = 1.62 + Math.sin(time * 2 + i) * 0.06;
    }
    if (beaconActive) {
      beaconColumn.material.opacity = 0.11 + Math.sin(time * 3) * 0.035;
      beaconHalo.material.opacity = 0.5 + Math.sin(time * 2.2) * 0.12;
      beaconRingMat.emissiveIntensity = 2.3 + Math.sin(time * 4) * 0.5;
    }

    // Moon glow breathes a little; clouds drift.
    moonGlow.material.opacity = 0.5 + Math.sin(time * 0.5) * 0.06;
    clouds.position.x = Math.sin(time * 0.012) * 8;
    clouds.position.z = Math.cos(time * 0.009) * 8;
    stars.rotation.y = time * 0.004;

    fx.update(dt);
  }

  function reset() {
    for (const core of cores) core.setCollected(false);
    for (const sentry of sentries) sentry.reset();
    setBeaconActive(false);
    fx.clear();
  }

  const spawn = new THREE.Vector3(0, 0, 6);
  const spawnHeading = Math.PI; // facing the beacon / north wing

  return {
    root,
    solids,
    cores,
    sentries,
    beacon: {
      position: BEACON_POS,
      group: beaconGroup,
      radius: CONFIG.beacon.radius,
      setActive: setBeaconActive,
      get active() {
        return beaconActive;
      },
    },
    fx,
    spawn,
    spawnHeading,
    update,
    reset,
  };
}

/* ------------------------------------------------------------ particles */

function createFx(parent, glowTexture) {
  const MAX = 360;
  const positions = new Float32Array(MAX * 3);
  const colors = new Float32Array(MAX * 3);
  const particles = [];

  for (let i = 0; i < MAX; i += 1) {
    particles.push({ alive: false, x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, r: 0, g: 0, b: 0, gravity: -6, drag: 1.4 });
    positions[i * 3 + 1] = -9999;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.22,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    }),
  );
  points.frustumCulled = false;
  parent.add(points);

  let cursor = 0;
  const color = new THREE.Color();

  function burst(position, hex, count = 18, speed = 3.4) {
    color.set(hex);
    for (let i = 0; i < count; i += 1) {
      const p = particles[cursor];
      cursor = (cursor + 1) % MAX;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(rand(-1, 1));
      const v = speed * rand(0.35, 1);
      p.alive = true;
      p.x = position.x;
      p.y = position.y;
      p.z = position.z;
      p.vx = Math.sin(phi) * Math.cos(theta) * v;
      p.vy = Math.abs(Math.cos(phi)) * v * 0.9 + 0.8;
      p.vz = Math.sin(phi) * Math.sin(theta) * v;
      p.life = 0;
      p.maxLife = rand(0.45, 1.05);
      p.r = color.r;
      p.g = color.g;
      p.b = color.b;
      p.gravity = rand(-7, -3);
      p.drag = rand(1.1, 2.2);
    }
  }

  function update(dt) {
    let dirty = false;
    for (let i = 0; i < MAX; i += 1) {
      const p = particles[i];
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.alive = false;
        p.y = -9999;
        positions[i * 3 + 1] = -9999;
        dirty = true;
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const fade = 1 - p.life / p.maxLife;
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;
      colors[i * 3] = p.r * fade;
      colors[i * 3 + 1] = p.g * fade;
      colors[i * 3 + 2] = p.b * fade;
      dirty = true;
    }
    if (dirty) {
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    }
  }

  function clear() {
    for (let i = 0; i < MAX; i += 1) {
      particles[i].alive = false;
      particles[i].y = -9999;
      positions[i * 3 + 1] = -9999;
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  }

  return { burst, update, clear };
}
