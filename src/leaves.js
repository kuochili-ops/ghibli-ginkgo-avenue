import * as THREE from 'three';
import { createFallingLeafMaterial } from './shaders.js';

/**
 * Builds a sculpted 3D bilobed fan-shaped Ginkgo leaf geometry with
 * gentle organic cupping and a slender stem (petiole).
 */
export function createGinkgoLeafGeometry() {
  const positions = [];
  const uvs = [];
  const indices = [];

  // Stem (petiole) at the bottom
  // 0: stem bottom-left, 1: stem bottom-right, 2: fan base center
  positions.push(
    -0.014, -0.22, 0.006,
     0.014, -0.22, 0.006,
     0.0,    0.0,  0.0
  );
  uvs.push(0.48, 0.0, 0.52, 0.0, 0.5, 0.25);
  indices.push(0, 1, 2);

  // Fan blade arc from -68° to +68° with characteristic central bilobed notch
  const segments = 12;
  const baseIdx = 2; // fan base center
  const firstRimIdx = 3;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0..1
    const angle = THREE.MathUtils.lerp(-1.18, 1.18, t); // radians around +Y
    const distFromCenter = Math.abs(t - 0.5) * 2.0; // 0 at notch, 1 at outer corners

    // Characteristic Ginkgo V-notch right at t = 0.5
    const notch = Math.exp(-Math.pow((t - 0.5) * 11.0, 2.0)) * 0.14;
    const scallop = Math.sin(t * Math.PI * 6.0) * 0.012;
    const radius = 0.28 - notch + scallop - Math.pow(distFromCenter, 2.5) * 0.03;

    const px = Math.sin(angle) * radius;
    const py = Math.cos(angle) * radius;
    // Gentle 3D cupping & slight wave so light catches each leaf naturally
    const pz = Math.pow(distFromCenter, 1.8) * 0.055 - Math.sin(t * Math.PI) * 0.025;

    positions.push(px, py, pz);
    uvs.push(t, 0.95 - notch * 1.5);
  }

  for (let i = 0; i < segments; i++) {
    indices.push(baseIdx, firstRimIdx + i, firstRimIdx + i + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const MAX_LEAVES = 2400;

export class FallingLeavesSystem {
  constructor(scene, sharedUniforms) {
    this.sharedUniforms = sharedUniforms;
    this.activeCount = 1400;
    this.gustEnergy = 0;

    // Interactive cursor wind target in world space
    this.cursorWorld = new THREE.Vector3(0, -100, 0);
    this.cursorVel = new THREE.Vector3();
    this.prevCursorWorld = new THREE.Vector3(0, -100, 0);
    this.cursorActive = false;

    const leafGeo = createGinkgoLeafGeometry();
    const leafMat = createFallingLeafMaterial(sharedUniforms);
    this.mesh = new THREE.InstancedMesh(leafGeo, leafMat, MAX_LEAVES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = this.activeCount;

    this.leaves = [];
    this.dummy = new THREE.Object3D();

    const palette = [
      new THREE.Color('#f8d23c'), // sunlit cadmium yellow
      new THREE.Color('#efb624'), // warm ginkgo gold
      new THREE.Color('#fce264'), // pale lemon highlight
      new THREE.Color('#df991d'), // deep amber gold
      new THREE.Color('#d2cc36'), // chartreuse-gold (from right trees)
      new THREE.Color('#e88326'), // occasional warm autumn orange
    ];

    for (let i = 0; i < MAX_LEAVES; i++) {
      const leaf = this._createLeafData(true);
      this.leaves.push(leaf);

      // Slight bias toward chartreuse for leaves on the right side
      let col;
      if (leaf.x > 1.2 && Math.random() < 0.35) {
        col = palette[4].clone();
      } else {
        col = palette[Math.floor(Math.random() * palette.length)].clone();
      }
      col.offsetHSL((Math.random() - 0.5) * 0.015, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.07);
      this.mesh.setColorAt(i, col);
    }

    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  _createLeafData(initialScatter = false) {
    // Spawn across the visible avenue corridor (from z = +18 to z = -72)
    const x = (Math.random() - 0.5) * 18.0;
    const z = 18.0 - Math.random() * 88.0;

    // On initial load, distribute leaves throughout the air AND some resting on the wet road
    let y;
    let resting = false;
    if (initialScatter) {
      if (Math.random() < 0.24) {
        resting = true;
        y = this._groundHeightAt(x);
      } else {
        y = 0.5 + Math.random() * 12.0;
      }
    } else {
      // Freshly shed from the overhanging golden canopy
      y = 5.5 + Math.random() * 7.5;
    }

    return {
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -(0.45 + Math.random() * 0.55),
      vz: (Math.random() - 0.5) * 0.35,
      rx: resting ? -Math.PI * 0.5 + (Math.random() - 0.5) * 0.1 : Math.random() * Math.PI * 2,
      ry: Math.random() * Math.PI * 2,
      rz: resting ? (Math.random() - 0.5) * 0.1 : Math.random() * Math.PI * 2,
      vrx: (Math.random() - 0.5) * 2.6,
      vry: (Math.random() - 0.5) * 2.2,
      vrz: (Math.random() - 0.5) * 2.4,
      phase: Math.random() * Math.PI * 2,
      flutterFreq: 1.8 + Math.random() * 2.2,
      glideAmp: 0.45 + Math.random() * 0.85,
      scale: 0.34 + Math.random() * 0.34,
      resting,
      restTimer: resting ? 3.0 + Math.random() * 12.0 : 0,
    };
  }

  _groundHeightAt(x) {
    // Road surface is y = 0.015; side walkways are slightly raised above curb (y = 0.085)
    return Math.abs(x) > 4.25 ? 0.085 : 0.018;
  }

  setDensity(count) {
    this.activeCount = Math.min(MAX_LEAVES, Math.max(100, Math.floor(count)));
    this.mesh.count = this.activeCount;
  }

  /**
   * Triggers a dramatic Miyazaki-style autumn gust sweeping down the avenue.
   */
  triggerGust() {
    this.gustEnergy = 1.65;
    for (let i = 0; i < this.activeCount; i++) {
      const l = this.leaves[i];
      if (l.resting && Math.random() < 0.65) {
        // Lift resting leaves off the wet asphalt into swirling air!
        l.resting = false;
        l.vy = 1.1 + Math.random() * 2.2;
        l.vx += (Math.random() - 0.35) * 2.4;
        l.vz += (Math.random() - 0.3) * 1.8;
      } else if (!l.resting && Math.random() < 0.35) {
        l.vx += 0.9 + Math.random() * 1.4;
        l.vy += (Math.random() - 0.45) * 0.9;
      }
    }
  }

  /**
   * Updates interactive mouse breeze position in 3D space.
   */
  setCursorWorld(point, active) {
    this.cursorActive = active;
    if (active && point) {
      this.cursorVel.subVectors(point, this.prevCursorWorld).clampLength(0, 1.5);
      this.prevCursorWorld.copy(point);
      this.cursorWorld.copy(point);
    } else {
      this.cursorVel.multiplyScalar(0.85);
    }
  }

  update(dt, elapsed) {
    const safeDt = Math.min(dt, 0.05);
    const windBase = this.sharedUniforms.uWindStrength.value;

    // Smoothly decay triggered gust energy
    this.gustEnergy = Math.max(0, this.gustEnergy - safeDt * 0.45);
    // Natural periodic gentle breeze swells
    const naturalSwell = Math.max(0, Math.sin(elapsed * 0.42) * 0.45 + Math.sin(elapsed * 0.95) * 0.2);
    const totalGust = this.gustEnergy + naturalSwell * windBase;
    this.sharedUniforms.uGust.value = totalGust;

    const dummy = this.dummy;
    const count = this.activeCount;

    for (let i = 0; i < count; i++) {
      const l = this.leaves[i];

      if (l.resting) {
        l.restTimer -= safeDt;

        // Interactive cursor breeze can swirl resting leaves off the road!
        if (this.cursorActive) {
          const dx = l.x - this.cursorWorld.x;
          const dz = l.z - this.cursorWorld.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < 9.5) {
            const strength = (1.0 - distSq / 9.5) * 1.8;
            l.resting = false;
            l.vy = 0.85 + strength * 1.3;
            l.vx = dx * 0.45 + this.cursorVel.x * 6.0;
            l.vz = dz * 0.45 + this.cursorVel.z * 6.0;
          }
        }

        if (l.restTimer <= 0) {
          // Respawn freshly up in the golden canopy
          Object.assign(l, this._createLeafData(false));
        }
      } else {
        // 3D poetic wind field
        const windX = (0.55 + totalGust * 1.35) * windBase * Math.cos(elapsed * 0.35 + l.z * 0.06);
        const windZ = (0.32 + totalGust * 0.85) * windBase * Math.sin(elapsed * 0.28 + l.x * 0.09);

        // Aerodynamic leaf flutter & gliding oscillation
        const flutter = Math.sin(elapsed * l.flutterFreq + l.phase);
        const flutterCos = Math.cos(elapsed * l.flutterFreq * 0.85 + l.phase);

        l.vx += (windX + flutter * l.glideAmp - l.vx) * safeDt * 1.8;
        l.vz += (windZ + flutterCos * l.glideAmp * 0.7 - l.vz) * safeDt * 1.8;

        // Terminal velocity with gentle lift during gusts & flutter arcs
        const targetVy = -0.62 - Math.abs(flutterCos) * 0.25 + totalGust * 0.16;
        l.vy += (targetVy - l.vy) * safeDt * 1.6;

        // Interactive cursor vortex swirl
        if (this.cursorActive) {
          const dx = l.x - this.cursorWorld.x;
          const dy = l.y - this.cursorWorld.y;
          const dz = l.z - this.cursorWorld.z;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < 14.0 && distSq > 0.01) {
            const inv = (1.0 - distSq / 14.0) * 4.5 * safeDt;
            // Swirl tangentially + upward lift
            l.vx += (-dz * 0.55 + this.cursorVel.x * 4.5) * inv;
            l.vz += (dx * 0.55 + this.cursorVel.z * 4.5) * inv;
            l.vy += 1.4 * inv;
          }
        }

        l.x += l.vx * safeDt;
        l.y += l.vy * safeDt;
        l.z += l.vz * safeDt;

        // Tumbling rotation synced with flutter
        l.rx += (l.vrx + flutter * 1.4) * safeDt;
        l.ry += (l.vry + windBase * 0.9) * safeDt;
        l.rz += (l.vrz + flutterCos * 1.6) * safeDt;

        // Ground landing check
        const groundY = this._groundHeightAt(l.x);
        if (l.y <= groundY) {
          l.y = groundY;
          l.resting = true;
          l.restTimer = 5.0 + Math.random() * 11.0;
          // Lie flat on the wet asphalt / curb
          l.rx = -Math.PI * 0.5 + (Math.random() - 0.5) * 0.08;
          l.rz = (Math.random() - 0.5) * 0.08;
        }

        // Keep leaves within avenue bounds
        if (l.x > 13.0) l.x = -12.5;
        if (l.x < -13.0) l.x = 12.5;
        if (l.z > 22.0) l.z = -66.0;
        if (l.z < -72.0) l.z = 18.0;
      }

      dummy.position.set(l.x, l.y, l.z);
      dummy.rotation.set(l.rx, l.ry, l.rz);
      dummy.scale.setScalar(l.scale);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
